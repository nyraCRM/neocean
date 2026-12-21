use axum::Json;
use axum::extract::State;
use axum::http::HeaderMap;
use axum_extra::extract::cookie::CookieJar;
use serde_json::{Value, json};

use crate::AppState;
use crate::api::authenticate;
use crate::error::AppError;
use crate::search;
use crate::store;

pub async fn handle(
    State(state): State<AppState>,
    headers: HeaderMap,
    jar: CookieJar,
    Json(body): Json<Value>,
) -> Result<Json<Value>, AppError> {
    let id = body.get("id").cloned().unwrap_or(Value::Null);
    let method = body.get("method").and_then(|m| m.as_str()).unwrap_or("");
    let result = match method {
        "initialize" => json!({
            "protocolVersion": "2024-11-05",
            "capabilities": { "tools": {} },
            "serverInfo": { "name": "neocean", "version": "0.1.0" }
        }),
        "notifications/initialized" | "ping" => json!({}),
        "tools/list" => json!({ "tools": tools() }),
        "tools/call" => {
            let (actor, _) = authenticate(&state, &headers, &jar).await?;
            let params = body.get("params").cloned().unwrap_or(json!({}));
            let name = params.get("name").and_then(|n| n.as_str()).unwrap_or("");
            let args = params.get("arguments").cloned().unwrap_or(json!({}));
            call_tool(&state, &actor, name, args).await?
        }
        _ => {
            return Ok(Json(json!({
                "jsonrpc": "2.0",
                "id": id,
                "error": { "code": -32601, "message": "method not found" }
            })));
        }
    };
    Ok(Json(
        json!({ "jsonrpc": "2.0", "id": id, "result": result }),
    ))
}

fn tools() -> Vec<Value> {
    let names = [
        ("search", "read"),
        ("get_page", "read"),
        ("list_databases", "read"),
        ("get_database", "read"),
        ("query_records", "read"),
        ("get_record", "read"),
        ("get_file", "read"),
        ("create_page", "write"),
        ("update_page", "write"),
        ("create_database", "write"),
        ("update_database", "write"),
        ("create_record", "write"),
        ("update_record", "write"),
        ("upload_file", "write"),
        ("delete_page", "delete"),
        ("delete_database", "delete"),
        ("delete_record", "delete"),
        ("delete_file", "delete"),
    ];
    names
        .into_iter()
        .map(|(name, grant)| {
            json!({
                "name": name,
                "description": format!("{name} ({grant} grant)"),
                "inputSchema": { "type": "object" }
            })
        })
        .collect()
}

async fn call_tool(
    state: &AppState,
    actor: &crate::auth::Actor,
    name: &str,
    args: Value,
) -> Result<Value, AppError> {
    // ponytail: MCP tools reuse the same store/search functions as HTTP; upload_file expects base64 in v1 MCP until multipart MCP lands.
    let text = match name {
        "search" => {
            let req =
                serde_json::from_value(args).map_err(|e| AppError::BadRequest(e.to_string()))?;
            search::search(&state.pool, actor, req).await?
        }
        "get_page" => {
            actor.require_read()?;
            let id = parse_id(&args, "id")?;
            let page = store::load_page(&state.pool, actor, id).await?;
            json!({
                "id": page.id, "title": page.title, "body": page.body, "space_id": page.space_id,
                "parent": { "kind": page.parent_kind, "id": page.parent_id },
                "children": store::children_of(&state.pool, "page", page.id).await?,
                "headings": crate::markdown::headings(&page.body)
            })
        }
        "list_databases" => {
            actor.require_read()?;
            let rows: Vec<(uuid::Uuid, uuid::Uuid, String)> = if let Some(ids) = &actor.space_ids {
                sqlx::query_as("SELECT id, space_id, title FROM databases WHERE workspace_id=$1 AND deleted_at IS NULL AND space_id = ANY($2)")
                    .bind(actor.workspace_id).bind(ids).fetch_all(&state.pool).await?
            } else {
                sqlx::query_as("SELECT id, space_id, title FROM databases WHERE workspace_id=$1 AND deleted_at IS NULL")
                    .bind(actor.workspace_id).fetch_all(&state.pool).await?
            };
            json!({ "databases": rows.into_iter().map(|(id, space_id, title)| json!({"id":id,"space_id":space_id,"title":title})).collect::<Vec<_>>() })
        }
        "get_database" => {
            let id = parse_id(&args, "id")?;
            let db = store::load_database(&state.pool, actor, id).await?;
            json!({ "id": db.id, "title": db.title, "properties": db.properties, "space_id": db.space_id })
        }
        "query_records" => {
            let id = parse_id(&args, "database_id").or_else(|_| parse_id(&args, "id"))?;
            let db = store::load_database(&state.pool, actor, id).await?;
            let rows: Vec<(uuid::Uuid, String, Value)> = sqlx::query_as(
                "SELECT id, title, properties FROM records WHERE database_id=$1 AND deleted_at IS NULL",
            )
            .bind(db.id)
            .fetch_all(&state.pool)
            .await?;
            json!({ "records": rows.into_iter().map(|(id, title, properties)| json!({"id":id,"title":title,"properties":properties})).collect::<Vec<_>>() })
        }
        "get_record" => {
            let id = parse_id(&args, "id")?;
            let rec = store::load_record(&state.pool, actor, id).await?;
            json!({
                "id": rec.id, "title": rec.title, "properties": rec.properties, "database_id": rec.database_id,
                "children": store::children_of(&state.pool, "record", rec.id).await?
            })
        }
        "get_file" => {
            let id = parse_id(&args, "id")?;
            let file = store::load_file(&state.pool, actor, id).await?;
            json!({
                "id": file.id, "filename": file.filename, "media_type": file.media_type,
                "extracted_text": file.extracted_text, "extraction_ok": file.extraction_ok
            })
        }
        "create_page" => {
            actor.require_write()?;
            let space_id = parse_id(&args, "space_id")?;
            let parent: crate::models::ParentRef = serde_json::from_value(
                args.get("parent")
                    .cloned()
                    .unwrap_or(json!({"kind":"space","id": space_id})),
            )
            .map_err(|e| AppError::BadRequest(e.to_string()))?;
            store::resolve_parent(&state.pool, actor, space_id, &parent).await?;
            let title = args
                .get("title")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .trim()
                .to_string();
            if title.is_empty() {
                return Err(AppError::BadRequest("title is required".into()));
            }
            let body = args
                .get("body")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .to_string();
            let id = uuid::Uuid::new_v4();
            sqlx::query("INSERT INTO pages (id, workspace_id, tenant_id, space_id, parent_kind, parent_id, title, body, created_by_type, created_by_id, updated_by_type, updated_by_id) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$9,$10)")
                .bind(id).bind(actor.workspace_id).bind(actor.tenant_id).bind(space_id)
                .bind(&parent.kind).bind(parent.id).bind(&title).bind(&body)
                .bind(actor.actor_type.as_str()).bind(actor.actor_id)
                .execute(&state.pool).await?;
            let path = store::parent_path(&state.pool, space_id, parent.kind, parent.id).await?;
            store::upsert_search_doc(
                &state.pool,
                id,
                "page",
                actor,
                space_id,
                id,
                &title,
                &body,
                &path,
                false,
            )
            .await?;
            store::log_activity(&state.pool, actor, space_id, "created", "page", id, &title)
                .await?;
            json!({ "id": id, "title": title })
        }
        "update_page" => {
            actor.require_write()?;
            let id = parse_id(&args, "id")?;
            let page = store::load_page(&state.pool, actor, id).await?;
            let title = args
                .get("title")
                .and_then(|v| v.as_str())
                .unwrap_or(&page.title)
                .to_string();
            let body = args
                .get("body")
                .and_then(|v| v.as_str())
                .unwrap_or(&page.body)
                .to_string();
            sqlx::query("UPDATE pages SET title=$1, body=$2, updated_at=now(), updated_by_type=$3, updated_by_id=$4 WHERE id=$5")
                .bind(&title).bind(&body).bind(actor.actor_type.as_str()).bind(actor.actor_id).bind(id)
                .execute(&state.pool).await?;
            let path =
                store::parent_path(&state.pool, page.space_id, page.parent_kind, page.parent_id)
                    .await?;
            store::upsert_search_doc(
                &state.pool,
                id,
                "page",
                actor,
                page.space_id,
                id,
                &title,
                &body,
                &path,
                false,
            )
            .await?;
            store::log_activity(
                &state.pool,
                actor,
                page.space_id,
                "updated",
                "page",
                id,
                &title,
            )
            .await?;
            json!({ "id": id, "title": title })
        }
        "create_database" => {
            actor.require_write()?;
            let space_id = parse_id(&args, "space_id")?;
            let parent: crate::models::ParentRef = serde_json::from_value(
                args.get("parent")
                    .cloned()
                    .unwrap_or(json!({"kind":"space","id": space_id})),
            )
            .map_err(|e| AppError::BadRequest(e.to_string()))?;
            store::resolve_parent(&state.pool, actor, space_id, &parent).await?;
            let title = args
                .get("title")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .trim()
                .to_string();
            let properties = args
                .get("properties")
                .cloned()
                .unwrap_or(json!([{"id":"title","name":"Title","type":"title"}]));
            let id = uuid::Uuid::new_v4();
            sqlx::query("INSERT INTO databases (id, workspace_id, tenant_id, space_id, parent_kind, parent_id, title, properties, created_by_type, created_by_id, updated_by_type, updated_by_id) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$9,$10)")
                .bind(id).bind(actor.workspace_id).bind(actor.tenant_id).bind(space_id)
                .bind(&parent.kind).bind(parent.id).bind(&title).bind(&properties)
                .bind(actor.actor_type.as_str()).bind(actor.actor_id)
                .execute(&state.pool).await?;
            store::log_activity(
                &state.pool,
                actor,
                space_id,
                "created",
                "database",
                id,
                &title,
            )
            .await?;
            json!({ "id": id, "title": title })
        }
        "update_database" => {
            actor.require_write()?;
            let id = parse_id(&args, "id")?;
            let db = store::load_database(&state.pool, actor, id).await?;
            let title = args
                .get("title")
                .and_then(|v| v.as_str())
                .unwrap_or(&db.title)
                .to_string();
            let properties = args.get("properties").cloned().unwrap_or(db.properties);
            sqlx::query("UPDATE databases SET title=$1, properties=$2, updated_at=now(), updated_by_type=$3, updated_by_id=$4 WHERE id=$5")
                .bind(&title).bind(&properties).bind(actor.actor_type.as_str()).bind(actor.actor_id).bind(id)
                .execute(&state.pool).await?;
            store::log_activity(
                &state.pool,
                actor,
                db.space_id,
                "updated",
                "database",
                id,
                &title,
            )
            .await?;
            json!({ "id": id, "title": title })
        }
        "create_record" => {
            actor.require_write()?;
            let database_id = parse_id(&args, "database_id").or_else(|_| parse_id(&args, "id"))?;
            let db = store::load_database(&state.pool, actor, database_id).await?;
            let properties = args.get("properties").cloned().unwrap_or(json!({}));
            let title = store::record_title(&properties);
            let id = uuid::Uuid::new_v4();
            sqlx::query("INSERT INTO records (id, workspace_id, tenant_id, space_id, database_id, title, properties, created_by_type, created_by_id, updated_by_type, updated_by_id) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$8,$9)")
                .bind(id).bind(actor.workspace_id).bind(actor.tenant_id).bind(db.space_id).bind(db.id)
                .bind(&title).bind(&properties).bind(actor.actor_type.as_str()).bind(actor.actor_id)
                .execute(&state.pool).await?;
            store::upsert_search_doc(
                &state.pool,
                id,
                "record",
                actor,
                db.space_id,
                db.id,
                &title,
                &store::record_body(&properties),
                std::slice::from_ref(&db.title),
                false,
            )
            .await?;
            store::log_activity(
                &state.pool,
                actor,
                db.space_id,
                "created",
                "record",
                id,
                &title,
            )
            .await?;
            json!({ "id": id, "title": title })
        }
        "update_record" => {
            actor.require_write()?;
            let id = parse_id(&args, "id")?;
            let rec = store::load_record(&state.pool, actor, id).await?;
            let mut merged = rec.properties.clone();
            if let (Some(dst), Some(src)) = (
                merged.as_object_mut(),
                args.get("properties").and_then(|v| v.as_object()),
            ) {
                for (k, v) in src {
                    dst.insert(k.clone(), v.clone());
                }
            }
            let title = store::record_title(&merged);
            sqlx::query("UPDATE records SET title=$1, properties=$2, updated_at=now(), updated_by_type=$3, updated_by_id=$4 WHERE id=$5")
                .bind(&title).bind(&merged).bind(actor.actor_type.as_str()).bind(actor.actor_id).bind(id)
                .execute(&state.pool).await?;
            store::upsert_search_doc(
                &state.pool,
                id,
                "record",
                actor,
                rec.space_id,
                rec.database_id,
                &title,
                &store::record_body(&merged),
                &[],
                false,
            )
            .await?;
            store::log_activity(
                &state.pool,
                actor,
                rec.space_id,
                "updated",
                "record",
                id,
                &title,
            )
            .await?;
            json!({ "id": id, "title": title })
        }
        "upload_file" => {
            actor.require_write()?;
            let space_id = parse_id(&args, "space_id")?;
            store::require_space(&state.pool, actor, space_id).await?;
            let filename = args
                .get("filename")
                .and_then(|v| v.as_str())
                .unwrap_or("upload")
                .to_string();
            let b64 = args
                .get("content_base64")
                .and_then(|v| v.as_str())
                .ok_or_else(|| AppError::BadRequest("content_base64 is required".into()))?;
            let bytes = base64_decode(b64)?;
            let media_type = crate::files::guess_media_type(&filename, "application/octet-stream");
            let id = uuid::Uuid::new_v4();
            crate::files::store_blob(&id.to_string(), &bytes).await?;
            let (extracted, ok) = crate::files::extract_text(&filename, &media_type, &bytes);
            sqlx::query("INSERT INTO files (id, workspace_id, tenant_id, space_id, filename, media_type, size_bytes, storage_key, extracted_text, extraction_ok, created_by_type, created_by_id, updated_by_type, updated_by_id) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$11,$12)")
                .bind(id).bind(actor.workspace_id).bind(actor.tenant_id).bind(space_id)
                .bind(&filename).bind(&media_type).bind(bytes.len() as i64).bind(id.to_string())
                .bind(&extracted).bind(ok).bind(actor.actor_type.as_str()).bind(actor.actor_id)
                .execute(&state.pool).await?;
            store::upsert_search_doc(
                &state.pool,
                id,
                "file",
                actor,
                space_id,
                space_id,
                &filename,
                extracted.as_deref().unwrap_or(""),
                &[],
                false,
            )
            .await?;
            store::log_activity(
                &state.pool,
                actor,
                space_id,
                "created",
                "file",
                id,
                &filename,
            )
            .await?;
            json!({ "id": id, "filename": filename, "extraction_ok": ok })
        }
        "delete_page" => delete_kind(state, actor, "page", parse_id(&args, "id")?).await?,
        "delete_database" => delete_kind(state, actor, "database", parse_id(&args, "id")?).await?,
        "delete_record" => delete_kind(state, actor, "record", parse_id(&args, "id")?).await?,
        "delete_file" => {
            actor.require_delete()?;
            let id = parse_id(&args, "id")?;
            let file = store::load_file(&state.pool, actor, id).await?;
            sqlx::query("UPDATE files SET deleted_at=now() WHERE id=$1")
                .bind(id)
                .execute(&state.pool)
                .await?;
            store::mark_search_deleted(&state.pool, &[id]).await?;
            store::log_activity(
                &state.pool,
                actor,
                file.space_id,
                "deleted",
                "file",
                id,
                &file.filename,
            )
            .await?;
            json!({ "ok": true })
        }
        _ => return Err(AppError::BadRequest(format!("unknown tool {name}"))),
    };
    Ok(json!({ "content": [{ "type": "text", "text": text.to_string() }] }))
}

async fn delete_kind(
    state: &AppState,
    actor: &crate::auth::Actor,
    kind: &str,
    id: uuid::Uuid,
) -> Result<Value, AppError> {
    actor.require_delete()?;
    let (space_id, title) = match kind {
        "page" => {
            let page = store::load_page(&state.pool, actor, id).await?;
            (page.space_id, page.title)
        }
        "database" => {
            let db = store::load_database(&state.pool, actor, id).await?;
            (db.space_id, db.title)
        }
        _ => {
            let rec = store::load_record(&state.pool, actor, id).await?;
            (rec.space_id, rec.title)
        }
    };
    let mut tx = state.pool.begin().await?;
    let ids = store::soft_delete_tree(&mut tx, kind, id).await?;
    tx.commit().await?;
    store::mark_search_deleted(&state.pool, &ids).await?;
    store::log_activity(&state.pool, actor, space_id, "deleted", kind, id, &title).await?;
    Ok(json!({ "ok": true }))
}

fn parse_id(args: &Value, key: &str) -> Result<uuid::Uuid, AppError> {
    args.get(key)
        .and_then(|v| v.as_str())
        .ok_or_else(|| AppError::BadRequest(format!("{key} is required")))
        .and_then(|s| {
            uuid::Uuid::parse_str(s)
                .map_err(|_| AppError::BadRequest(format!("{key} must be a uuid")))
        })
}

fn base64_decode(input: &str) -> Result<Vec<u8>, AppError> {
    fn val(c: u8) -> Option<u8> {
        match c {
            b'A'..=b'Z' => Some(c - b'A'),
            b'a'..=b'z' => Some(c - b'a' + 26),
            b'0'..=b'9' => Some(c - b'0' + 52),
            b'+' => Some(62),
            b'/' => Some(63),
            _ => None,
        }
    }
    let clean: Vec<u8> = input.bytes().filter(|b| !b.is_ascii_whitespace()).collect();
    let mut out = Vec::new();
    for chunk in clean.chunks(4) {
        let mut buf = [0u8; 4];
        let mut pad = 0;
        for (i, b) in chunk.iter().enumerate() {
            if *b == b'=' {
                pad += 1;
                buf[i] = 0;
            } else {
                buf[i] = val(*b).ok_or_else(|| AppError::BadRequest("invalid base64".into()))?;
            }
        }
        out.push((buf[0] << 2) | (buf[1] >> 4));
        if pad < 2 {
            out.push((buf[1] << 4) | (buf[2] >> 2));
        }
        if pad < 1 {
            out.push((buf[2] << 6) | buf[3]);
        }
    }
    Ok(out)
}
