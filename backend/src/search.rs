use sqlx::PgPool;
use uuid::Uuid;

use crate::auth::Actor;
use crate::error::{AppError, AppResult};
use crate::markdown;
use crate::models::*;
use crate::rank::{StreamHit, diversify, rrf_fuse};
use crate::rewrite::{self, RewriteResult};
use crate::store;

pub async fn search(
    pool: &PgPool,
    actor: &Actor,
    req: SearchRequest,
) -> AppResult<serde_json::Value> {
    actor.require_read()?;
    let prompt = req.prompt.trim();
    if prompt.is_empty() {
        return Err(AppError::BadRequest("prompt is required".into()));
    }
    let limit = req.limit.unwrap_or(20).clamp(1, 50);
    let offset = req.offset.unwrap_or(0).max(0);
    let pool_limit = (limit * 2).max(40);
    let spaces = actor.allowed_spaces(req.space_id)?;
    let types = req
        .types
        .clone()
        .unwrap_or_else(|| vec!["page".into(), "record".into(), "file".into()]);

    let (provider, w_lex, w_vec, rrf_k, max_per_source, _rerank) =
        store::settings(pool, actor.workspace_id).await?;
    let rewritten = rewrite::rewrite(prompt, &provider).await;

    let lexical = lexical_stream(
        pool,
        actor.workspace_id,
        spaces.as_deref(),
        &types,
        &rewritten.rewritten_query,
        pool_limit,
    )
    .await?;
    // ponytail: embeddings stay off until an embedding provider is chosen (PRD §12). Vector stream is empty; RRF must still rank lexical hits.
    let vector: Vec<StreamHit> = Vec::new();

    let fused = rrf_fuse(&lexical, &vector, w_lex as f64, w_vec as f64, rrf_k as f64);
    let diversified = diversify(fused, max_per_source as usize, (limit + offset) as usize);
    let page: Vec<_> = diversified
        .into_iter()
        .skip(offset as usize)
        .take(limit as usize)
        .collect();

    let mut hits = Vec::new();
    for item in &page {
        if let Some(hit) = hydrate_hit(pool, actor, item.id, item.score, &rewritten).await? {
            hits.push(hit);
        }
    }

    let answer = if rewrite::looks_like_question(prompt) {
        assemble_answer(prompt, &hits, pool, actor)
            .await
            .ok()
            .flatten()
    } else {
        None
    };

    let mut body = serde_json::json!({
        "rewritten_query": rewritten.rewritten_query,
        "rewrite_failed": rewritten.rewrite_failed,
        "hits": hits,
    });
    if let Some(answer) = answer {
        body["answer"] = serde_json::to_value(answer).unwrap_or(serde_json::Value::Null);
    }
    Ok(body)
}

async fn lexical_stream(
    pool: &PgPool,
    workspace_id: Uuid,
    spaces: Option<&[Uuid]>,
    types: &[String],
    query: &str,
    pool_limit: i64,
) -> AppResult<Vec<StreamHit>> {
    let rows: Vec<(Uuid, Uuid)> = if let Some(spaces) = spaces {
        sqlx::query_as(
            "SELECT object_id, source_id FROM search_docs
             WHERE workspace_id = $1 AND deleted = false AND space_id = ANY($2)
               AND object_type = ANY($3)
               AND tsv @@ plainto_tsquery('english', $4)
             ORDER BY ts_rank_cd(tsv, plainto_tsquery('english', $4)) DESC, object_id
             LIMIT $5",
        )
        .bind(workspace_id)
        .bind(spaces)
        .bind(types)
        .bind(query)
        .bind(pool_limit)
        .fetch_all(pool)
        .await?
    } else {
        sqlx::query_as(
            "SELECT object_id, source_id FROM search_docs
             WHERE workspace_id = $1 AND deleted = false
               AND object_type = ANY($2)
               AND tsv @@ plainto_tsquery('english', $3)
             ORDER BY ts_rank_cd(tsv, plainto_tsquery('english', $3)) DESC, object_id
             LIMIT $4",
        )
        .bind(workspace_id)
        .bind(types)
        .bind(query)
        .bind(pool_limit)
        .fetch_all(pool)
        .await?
    };
    Ok(rows
        .into_iter()
        .map(|(id, source_id)| StreamHit { id, source_id })
        .collect())
}

async fn hydrate_hit(
    pool: &PgPool,
    actor: &Actor,
    id: Uuid,
    score: f64,
    rewritten: &RewriteResult,
) -> AppResult<Option<SearchHit>> {
    let doc: Option<SearchDoc> = sqlx::query_as(
        "SELECT object_id, object_type, space_id, source_id, title, body, parent_path, actor_type, actor_name, updated_at
         FROM search_docs WHERE object_id = $1 AND deleted = false AND workspace_id = $2",
    )
    .bind(id)
    .bind(actor.workspace_id)
    .fetch_optional(pool)
    .await?;
    let Some(doc) = doc else { return Ok(None) };
    if !actor.can_see_space(doc.space_id) {
        return Ok(None);
    }
    let space_name = store::space_name(pool, doc.space_id)
        .await
        .unwrap_or_default();
    let snippet = snippet(&doc.body, &rewritten.rewritten_query);
    let (section, heading_anchor, file_page) = locator(&doc, &rewritten.rewritten_query);
    Ok(Some(SearchHit {
        object_type: doc.object_type,
        id: doc.object_id,
        title: doc.title,
        snippet,
        space_id: doc.space_id,
        space_name,
        score,
        section,
        heading_anchor,
        file_page,
        parent_path: doc.parent_path,
        actor_type: doc.actor_type,
        actor_name: doc.actor_name,
        updated_at: doc.updated_at,
    }))
}

fn snippet(body: &str, query: &str) -> String {
    let lower = body.to_lowercase();
    let term = query
        .split_whitespace()
        .find(|t| t.len() > 2)
        .unwrap_or(query)
        .to_lowercase();
    if let Some(idx) = lower.find(&term) {
        let start = floor_char(body, idx.saturating_sub(80));
        let end = ceil_char(body, (idx + 160).min(body.len()));
        body[start..end].trim().to_string()
    } else {
        body.chars().take(240).collect()
    }
}

fn locator(doc: &SearchDoc, query: &str) -> (Option<String>, Option<String>, Option<i32>) {
    if doc.object_type == "record" {
        return (None, None, None);
    }
    let lower = doc.body.to_lowercase();
    let term = query.split_whitespace().next().unwrap_or("").to_lowercase();
    let offset = lower.find(&term).unwrap_or(0);
    if doc.object_type == "file" {
        let page = file_page_at(&doc.body, offset);
        let heading = markdown::heading_above(&doc.body, offset);
        return (
            heading.as_ref().map(|h| h.text.clone()),
            heading.as_ref().map(|h| h.anchor.clone()),
            page,
        );
    }
    match markdown::heading_above(&doc.body, offset) {
        Some(h) => (Some(h.text), Some(h.anchor), None),
        None => (None, None, None),
    }
}

fn file_page_at(body: &str, offset: usize) -> Option<i32> {
    let prefix = &body[..offset.min(body.len())];
    let pages = prefix.matches('\u{000c}').count() as i32;
    if body.contains('\u{000c}') {
        Some(pages + 1)
    } else {
        None
    }
}

async fn assemble_answer(
    prompt: &str,
    hits: &[SearchHit],
    pool: &PgPool,
    actor: &Actor,
) -> AppResult<Option<Answer>> {
    let terms: Vec<String> = prompt
        .split_whitespace()
        .map(|t| {
            t.trim_matches(|c: char| !c.is_alphanumeric())
                .to_lowercase()
        })
        .filter(|t| t.len() > 2)
        .collect();
    let mut spans = Vec::new();
    for hit in hits.iter().take(5) {
        let doc: Option<(String,)> =
            sqlx::query_as("SELECT body FROM search_docs WHERE object_id = $1 AND deleted = false")
                .bind(hit.id)
                .fetch_optional(pool)
                .await?;
        let Some((body,)) = doc else { continue };
        if !actor.can_see_space(hit.space_id) {
            continue;
        }
        for sentence in split_sentences(&body) {
            let lower = sentence.to_lowercase();
            if terms.iter().any(|t| lower.contains(t)) && sentence.split_whitespace().count() >= 4 {
                spans.push(AnswerSpan {
                    text: sentence.trim().to_string(),
                    citation: Citation {
                        object_type: hit.object_type.clone(),
                        id: hit.id,
                        title: hit.title.clone(),
                        parent_path: hit.parent_path.clone(),
                        section: hit.section.clone(),
                        heading_anchor: hit.heading_anchor.clone(),
                        file_page: hit.file_page,
                    },
                });
            }
            if spans.len() >= 3 {
                break;
            }
        }
        if spans.len() >= 3 {
            break;
        }
    }
    if spans.is_empty() {
        Ok(None)
    } else {
        Ok(Some(Answer { spans }))
    }
}

fn floor_char(s: &str, mut i: usize) -> usize {
    while i > 0 && !s.is_char_boundary(i) {
        i -= 1;
    }
    i
}

fn ceil_char(s: &str, mut i: usize) -> usize {
    while i < s.len() && !s.is_char_boundary(i) {
        i += 1;
    }
    i
}

fn split_sentences(body: &str) -> Vec<String> {
    body.split(['.', '\n'])
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .collect()
}
