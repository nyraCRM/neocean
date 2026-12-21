use chrono::{Duration, Utc};
use serde_json::{Value, json};
use sqlx::{PgPool, Postgres, Transaction};
use uuid::Uuid;

use crate::auth::{Actor, ActorType, hash_password, hash_token};
use crate::error::{AppError, AppResult};
use crate::models::*;

pub async fn migrate(pool: &PgPool) -> AppResult<()> {
    sqlx::migrate!("./migrations")
        .run(pool)
        .await
        .map_err(|e| AppError::Internal(e.into()))?;
    Ok(())
}

pub async fn seed(pool: &PgPool) -> AppResult<()> {
    let existing: Option<(Uuid,)> = sqlx::query_as("SELECT id FROM workspaces LIMIT 1")
        .fetch_optional(pool)
        .await?;
    let workspace_id = if let Some((id,)) = existing {
        id
    } else {
        let id = Uuid::new_v4();
        sqlx::query("INSERT INTO workspaces (id, tenant_id, name) VALUES ($1, $1, $2)")
            .bind(id)
            .bind("Neocean")
            .execute(pool)
            .await?;
        sqlx::query("INSERT INTO settings (workspace_id, tenant_id) VALUES ($1, $1)")
            .bind(id)
            .execute(pool)
            .await?;
        let space_id = Uuid::new_v4();
        sqlx::query(
            "INSERT INTO spaces (id, workspace_id, tenant_id, name) VALUES ($1, $2, $2, $3)",
        )
        .bind(space_id)
        .bind(id)
        .bind("General")
        .execute(pool)
        .await?;
        id
    };

    let user_count: (i64,) = sqlx::query_as("SELECT count(*) FROM users WHERE workspace_id = $1")
        .bind(workspace_id)
        .fetch_one(pool)
        .await?;
    if user_count.0 == 0 {
        let password = std::env::var("ADMIN_PASSWORD").map_err(|_| {
            AppError::Internal(anyhow::anyhow!(
                "ADMIN_PASSWORD must be set to seed the first admin"
            ))
        })?;
        if password.is_empty() {
            return Err(AppError::Internal(anyhow::anyhow!(
                "ADMIN_PASSWORD must be set to seed the first admin"
            )));
        }
        let hash = hash_password(&password)?;
        sqlx::query(
            "INSERT INTO users (id, workspace_id, tenant_id, userid, password_hash, is_admin)
             VALUES ($1, $2, $2, 'admin', $3, true)",
        )
        .bind(Uuid::new_v4())
        .bind(workspace_id)
        .bind(hash)
        .execute(pool)
        .await?;
        tracing::info!("seeded admin user");
    }
    Ok(())
}

pub async fn workspace_id(pool: &PgPool) -> AppResult<Uuid> {
    let (id,): (Uuid,) = sqlx::query_as("SELECT id FROM workspaces LIMIT 1")
        .fetch_one(pool)
        .await?;
    Ok(id)
}

pub async fn login(
    pool: &PgPool,
    userid: &str,
    password: &str,
    dummy_hash: &str,
) -> AppResult<(String, String, bool)> {
    let row: Option<(Uuid, Uuid, String, bool, String)> = sqlx::query_as(
        "SELECT id, workspace_id, password_hash, is_admin, userid FROM users WHERE userid = $1",
    )
    .bind(userid)
    .fetch_optional(pool)
    .await?;
    let (user_id, workspace_id, hash, is_admin, name) = match row {
        Some(row) => row,
        None => {
            let _ = crate::auth::verify_password(password, dummy_hash);
            return Err(AppError::BadLogin);
        }
    };
    if !crate::auth::verify_password(password, &hash) {
        return Err(AppError::BadLogin);
    }
    let token = crate::auth::random_token();
    sqlx::query(
        "INSERT INTO sessions (id, workspace_id, tenant_id, user_id, token_hash, expires_at)
         VALUES ($1, $2, $2, $3, $4, $5)",
    )
    .bind(Uuid::new_v4())
    .bind(workspace_id)
    .bind(user_id)
    .bind(hash_token(&token))
    .bind(Utc::now() + Duration::days(14))
    .execute(pool)
    .await?;
    Ok((token, name, is_admin))
}

pub async fn logout(pool: &PgPool, token: &str) -> AppResult<()> {
    sqlx::query("DELETE FROM sessions WHERE token_hash = $1")
        .bind(hash_token(token))
        .execute(pool)
        .await?;
    Ok(())
}

pub async fn actor_from_session(pool: &PgPool, token: &str) -> AppResult<Actor> {
    let row: Option<(Uuid, Uuid, Uuid, String, bool)> = sqlx::query_as(
        "SELECT s.workspace_id, s.tenant_id, u.id, u.userid, u.is_admin
         FROM sessions s JOIN users u ON u.id = s.user_id
         WHERE s.token_hash = $1 AND s.expires_at > now()",
    )
    .bind(hash_token(token))
    .fetch_optional(pool)
    .await?;
    let (workspace_id, tenant_id, user_id, userid, is_admin) =
        row.ok_or(AppError::Unauthenticated)?;
    Ok(Actor {
        workspace_id,
        tenant_id,
        actor_type: ActorType::Human,
        actor_id: user_id,
        actor_name: userid,
        is_admin,
        space_ids: None,
        can_read: true,
        can_write: true,
        can_delete: true,
    })
}

pub async fn actor_from_key(pool: &PgPool, secret: &str) -> AppResult<Actor> {
    let row: Option<(Uuid, Uuid, Uuid, String, bool, bool, bool)> = sqlx::query_as(
        "SELECT workspace_id, tenant_id, id, name, can_read, can_write, can_delete
         FROM agent_keys WHERE secret_hash = $1 AND revoked_at IS NULL",
    )
    .bind(hash_token(secret))
    .fetch_optional(pool)
    .await?;
    let (workspace_id, tenant_id, key_id, name, can_read, can_write, can_delete) =
        row.ok_or(AppError::Unauthenticated)?;
    let spaces: Vec<(Uuid,)> =
        sqlx::query_as("SELECT space_id FROM agent_key_spaces WHERE key_id = $1")
            .bind(key_id)
            .fetch_all(pool)
            .await?;
    Ok(Actor {
        workspace_id,
        tenant_id,
        actor_type: ActorType::Agent,
        actor_id: key_id,
        actor_name: name,
        is_admin: false,
        space_ids: Some(spaces.into_iter().map(|s| s.0).collect()),
        can_read,
        can_write,
        can_delete,
    })
}

pub async fn space_name(pool: &PgPool, space_id: Uuid) -> AppResult<String> {
    let row: Option<(String,)> = sqlx::query_as("SELECT name FROM spaces WHERE id = $1")
        .bind(space_id)
        .fetch_optional(pool)
        .await?;
    row.map(|r| r.0).ok_or(AppError::NotFound)
}

pub async fn actor_name(pool: &PgPool, actor_type: &str, actor_id: Uuid) -> String {
    if actor_type == "human" {
        sqlx::query_as::<_, (String,)>("SELECT userid FROM users WHERE id = $1")
            .bind(actor_id)
            .fetch_optional(pool)
            .await
            .ok()
            .flatten()
            .map(|r| r.0)
            .unwrap_or_else(|| "human".into())
    } else {
        sqlx::query_as::<_, (String,)>("SELECT name FROM agent_keys WHERE id = $1")
            .bind(actor_id)
            .fetch_optional(pool)
            .await
            .ok()
            .flatten()
            .map(|r| r.0)
            .unwrap_or_else(|| "agent".into())
    }
}

pub async fn list_spaces(pool: &PgPool, actor: &Actor) -> AppResult<Vec<Value>> {
    actor.require_read()?;
    let rows: Vec<(Uuid, String)> = if let Some(ids) = &actor.space_ids {
        sqlx::query_as(
            "SELECT id, name FROM spaces WHERE workspace_id = $1 AND id = ANY($2) ORDER BY name",
        )
        .bind(actor.workspace_id)
        .bind(ids)
        .fetch_all(pool)
        .await?
    } else {
        sqlx::query_as("SELECT id, name FROM spaces WHERE workspace_id = $1 ORDER BY name")
            .bind(actor.workspace_id)
            .fetch_all(pool)
            .await?
    };
    let mut out = Vec::new();
    for (id, name) in rows {
        let pages: (i64,) =
            sqlx::query_as("SELECT count(*) FROM pages WHERE space_id = $1 AND deleted_at IS NULL")
                .bind(id)
                .fetch_one(pool)
                .await?;
        let databases: (i64,) = sqlx::query_as(
            "SELECT count(*) FROM databases WHERE space_id = $1 AND deleted_at IS NULL",
        )
        .bind(id)
        .fetch_one(pool)
        .await?;
        let files: (i64,) =
            sqlx::query_as("SELECT count(*) FROM files WHERE space_id = $1 AND deleted_at IS NULL")
                .bind(id)
                .fetch_one(pool)
                .await?;
        out.push(json!({
            "id": id,
            "name": name,
            "page_count": pages.0,
            "database_count": databases.0,
            "file_count": files.0
        }));
    }
    Ok(out)
}

pub async fn require_space(pool: &PgPool, actor: &Actor, space_id: Uuid) -> AppResult<String> {
    if !actor.can_see_space(space_id) {
        return Err(AppError::NotFound);
    }
    let row: Option<(String,)> =
        sqlx::query_as("SELECT name FROM spaces WHERE id = $1 AND workspace_id = $2")
            .bind(space_id)
            .bind(actor.workspace_id)
            .fetch_optional(pool)
            .await?;
    row.map(|r| r.0).ok_or(AppError::NotFound)
}

pub async fn parent_path(
    pool: &PgPool,
    space_id: Uuid,
    mut kind: String,
    mut id: Uuid,
) -> AppResult<Vec<String>> {
    let mut path = Vec::new();
    for _ in 0..64 {
        match kind.as_str() {
            "space" => break,
            "page" => {
                let row: Option<(String, String, Uuid)> = sqlx::query_as(
                    "SELECT title, parent_kind, parent_id FROM pages WHERE id = $1 AND space_id = $2",
                )
                .bind(id)
                .bind(space_id)
                .fetch_optional(pool)
                .await?;
                let Some((title, parent_kind, parent_id)) = row else {
                    break;
                };
                path.push(title);
                kind = parent_kind;
                id = parent_id;
            }
            "record" => {
                let row: Option<(String, Uuid)> = sqlx::query_as(
                    "SELECT title, database_id FROM records WHERE id = $1 AND space_id = $2",
                )
                .bind(id)
                .bind(space_id)
                .fetch_optional(pool)
                .await?;
                let Some((title, database_id)) = row else {
                    break;
                };
                path.push(title);
                let db: Option<(String, String, Uuid)> = sqlx::query_as(
                    "SELECT title, parent_kind, parent_id FROM databases WHERE id = $1",
                )
                .bind(database_id)
                .fetch_optional(pool)
                .await?;
                let Some((db_title, parent_kind, parent_id)) = db else {
                    break;
                };
                path.push(db_title);
                kind = parent_kind;
                id = parent_id;
            }
            "database" => {
                let row: Option<(String, String, Uuid)> = sqlx::query_as(
                    "SELECT title, parent_kind, parent_id FROM databases WHERE id = $1 AND space_id = $2",
                )
                .bind(id)
                .bind(space_id)
                .fetch_optional(pool)
                .await?;
                let Some((title, parent_kind, parent_id)) = row else {
                    break;
                };
                path.push(title);
                kind = parent_kind;
                id = parent_id;
            }
            _ => break,
        }
    }
    path.reverse();
    Ok(path)
}

pub async fn resolve_parent(
    pool: &PgPool,
    actor: &Actor,
    space_id: Uuid,
    parent: &ParentRef,
) -> AppResult<()> {
    require_space(pool, actor, space_id).await?;
    match parent.kind.as_str() {
        "space" => {
            if parent.id != space_id {
                return Err(AppError::BadRequest(
                    "parent space must match space_id".into(),
                ));
            }
        }
        "page" => {
            let row: Option<(Uuid, Option<chrono::DateTime<Utc>>)> =
                sqlx::query_as("SELECT space_id, deleted_at FROM pages WHERE id = $1")
                    .bind(parent.id)
                    .fetch_optional(pool)
                    .await?;
            match row {
                Some((sid, None)) if sid == space_id && actor.can_see_space(sid) => {}
                _ => return Err(AppError::NotFound),
            }
        }
        "record" => {
            let row: Option<(Uuid, Option<chrono::DateTime<Utc>>)> =
                sqlx::query_as("SELECT space_id, deleted_at FROM records WHERE id = $1")
                    .bind(parent.id)
                    .fetch_optional(pool)
                    .await?;
            match row {
                Some((sid, None)) if sid == space_id && actor.can_see_space(sid) => {}
                _ => return Err(AppError::NotFound),
            }
        }
        _ => {
            return Err(AppError::BadRequest(
                "parent kind must be space, page, or record".into(),
            ));
        }
    }
    Ok(())
}

pub async fn would_cycle(
    pool: &PgPool,
    moving_kind: &str,
    moving_id: Uuid,
    new_parent: &ParentRef,
) -> AppResult<bool> {
    if new_parent.kind == "space" {
        return Ok(false);
    }
    if new_parent.kind == moving_kind && new_parent.id == moving_id {
        return Ok(true);
    }
    let descendants = descendants(pool, moving_kind, moving_id).await?;
    Ok(descendants
        .iter()
        .any(|(kind, id)| kind == &new_parent.kind && *id == new_parent.id))
}

pub async fn descendants(pool: &PgPool, kind: &str, id: Uuid) -> AppResult<Vec<(String, Uuid)>> {
    let mut out = Vec::new();
    let mut stack = vec![(kind.to_string(), id)];
    while let Some((kind, id)) = stack.pop() {
        match kind.as_str() {
            "page" => {
                let pages: Vec<(Uuid,)> = sqlx::query_as(
                    "SELECT id FROM pages WHERE parent_kind = 'page' AND parent_id = $1 AND deleted_at IS NULL",
                )
                .bind(id)
                .fetch_all(pool)
                .await?;
                let dbs: Vec<(Uuid,)> = sqlx::query_as(
                    "SELECT id FROM databases WHERE parent_kind = 'page' AND parent_id = $1 AND deleted_at IS NULL",
                )
                .bind(id)
                .fetch_all(pool)
                .await?;
                for (cid,) in pages {
                    out.push(("page".into(), cid));
                    stack.push(("page".into(), cid));
                }
                for (cid,) in dbs {
                    out.push(("database".into(), cid));
                    stack.push(("database".into(), cid));
                }
            }
            "database" => {
                let records: Vec<(Uuid,)> = sqlx::query_as(
                    "SELECT id FROM records WHERE database_id = $1 AND deleted_at IS NULL",
                )
                .bind(id)
                .fetch_all(pool)
                .await?;
                for (cid,) in records {
                    out.push(("record".into(), cid));
                    stack.push(("record".into(), cid));
                }
            }
            "record" => {
                let pages: Vec<(Uuid,)> = sqlx::query_as(
                    "SELECT id FROM pages WHERE parent_kind = 'record' AND parent_id = $1 AND deleted_at IS NULL",
                )
                .bind(id)
                .fetch_all(pool)
                .await?;
                let dbs: Vec<(Uuid,)> = sqlx::query_as(
                    "SELECT id FROM databases WHERE parent_kind = 'record' AND parent_id = $1 AND deleted_at IS NULL",
                )
                .bind(id)
                .fetch_all(pool)
                .await?;
                for (cid,) in pages {
                    out.push(("page".into(), cid));
                    stack.push(("page".into(), cid));
                }
                for (cid,) in dbs {
                    out.push(("database".into(), cid));
                    stack.push(("database".into(), cid));
                }
            }
            _ => {}
        }
    }
    Ok(out)
}

pub async fn log_activity(
    pool: &PgPool,
    actor: &Actor,
    space_id: Uuid,
    action: &str,
    object_type: &str,
    object_id: Uuid,
    object_title: &str,
) -> AppResult<()> {
    sqlx::query(
        "INSERT INTO activity (id, workspace_id, tenant_id, space_id, actor_type, actor_id, actor_name, action, object_type, object_id, object_title)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)",
    )
    .bind(Uuid::new_v4())
    .bind(actor.workspace_id)
    .bind(actor.tenant_id)
    .bind(space_id)
    .bind(actor.actor_type.as_str())
    .bind(actor.actor_id)
    .bind(&actor.actor_name)
    .bind(action)
    .bind(object_type)
    .bind(object_id)
    .bind(object_title)
    .execute(pool)
    .await?;
    Ok(())
}

#[allow(clippy::too_many_arguments)]
pub async fn upsert_search_doc(
    pool: &PgPool,
    object_id: Uuid,
    object_type: &str,
    actor: &Actor,
    space_id: Uuid,
    source_id: Uuid,
    title: &str,
    body: &str,
    parent_path: &[String],
    deleted: bool,
) -> AppResult<()> {
    sqlx::query(
        "INSERT INTO search_docs (object_id, object_type, workspace_id, tenant_id, space_id, source_id, title, body, parent_path, actor_type, actor_name, updated_at, deleted)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11, now(), $12)
         ON CONFLICT (object_id) DO UPDATE SET
           title = EXCLUDED.title, body = EXCLUDED.body, parent_path = EXCLUDED.parent_path,
           actor_type = EXCLUDED.actor_type, actor_name = EXCLUDED.actor_name,
           updated_at = now(), deleted = EXCLUDED.deleted, space_id = EXCLUDED.space_id, source_id = EXCLUDED.source_id",
    )
    .bind(object_id)
    .bind(object_type)
    .bind(actor.workspace_id)
    .bind(actor.tenant_id)
    .bind(space_id)
    .bind(source_id)
    .bind(title)
    .bind(body)
    .bind(parent_path)
    .bind(actor.actor_type.as_str())
    .bind(&actor.actor_name)
    .bind(deleted)
    .execute(pool)
    .await?;
    Ok(())
}

pub async fn mark_search_deleted(pool: &PgPool, ids: &[Uuid]) -> AppResult<()> {
    if ids.is_empty() {
        return Ok(());
    }
    sqlx::query(
        "UPDATE search_docs SET deleted = true, updated_at = now() WHERE object_id = ANY($1)",
    )
    .bind(ids)
    .execute(pool)
    .await?;
    Ok(())
}

pub fn record_title(properties: &Value) -> String {
    properties
        .get("title")
        .and_then(|v| v.as_str())
        .unwrap_or("Untitled")
        .to_string()
}

pub fn record_body(properties: &Value) -> String {
    match properties {
        Value::Object(map) => map
            .values()
            .map(|v| match v {
                Value::String(s) => s.clone(),
                other => other.to_string(),
            })
            .collect::<Vec<_>>()
            .join("\n"),
        other => other.to_string(),
    }
}

pub async fn children_of(
    pool: &PgPool,
    parent_kind: &str,
    parent_id: Uuid,
) -> AppResult<Vec<Value>> {
    let pages: Vec<(Uuid, String)> = sqlx::query_as(
        "SELECT id, title FROM pages WHERE parent_kind = $1 AND parent_id = $2 AND deleted_at IS NULL ORDER BY title",
    )
    .bind(parent_kind)
    .bind(parent_id)
    .fetch_all(pool)
    .await?;
    let dbs: Vec<(Uuid, String)> = sqlx::query_as(
        "SELECT id, title FROM databases WHERE parent_kind = $1 AND parent_id = $2 AND deleted_at IS NULL ORDER BY title",
    )
    .bind(parent_kind)
    .bind(parent_id)
    .fetch_all(pool)
    .await?;
    let mut out = Vec::new();
    for (id, title) in pages {
        out.push(json!({"object_type":"page","id":id,"title":title}));
    }
    for (id, title) in dbs {
        out.push(json!({"object_type":"database","id":id,"title":title}));
    }
    Ok(out)
}

pub async fn provenance(
    pool: &PgPool,
    actor_type: &str,
    actor_id: Uuid,
    created_at: chrono::DateTime<Utc>,
    updated_at: chrono::DateTime<Utc>,
) -> Provenance {
    Provenance {
        actor_type: actor_type.to_string(),
        actor_id,
        actor_name: actor_name(pool, actor_type, actor_id).await,
        created_at,
        updated_at,
    }
}

pub async fn settings(
    pool: &PgPool,
    workspace_id: Uuid,
) -> AppResult<(String, f32, f32, i32, i32, bool)> {
    sqlx::query_as(
        "SELECT rewrite_provider, w_lex, w_vec, rrf_k, max_per_source, rerank_enabled FROM settings WHERE workspace_id = $1",
    )
    .bind(workspace_id)
    .fetch_one(pool)
    .await
    .map_err(Into::into)
}

pub async fn load_page(pool: &PgPool, actor: &Actor, id: Uuid) -> AppResult<PageRow> {
    actor.require_read()?;
    let row: Option<PageRow> = sqlx::query_as("SELECT * FROM pages WHERE id = $1")
        .bind(id)
        .fetch_optional(pool)
        .await?;
    match row {
        Some(page)
            if page.deleted_at.is_none()
                && page.workspace_id == actor.workspace_id
                && actor.can_see_space(page.space_id) =>
        {
            Ok(page)
        }
        _ => Err(AppError::NotFound),
    }
}

pub async fn load_database(pool: &PgPool, actor: &Actor, id: Uuid) -> AppResult<DatabaseRow> {
    actor.require_read()?;
    let row: Option<DatabaseRow> = sqlx::query_as("SELECT * FROM databases WHERE id = $1")
        .bind(id)
        .fetch_optional(pool)
        .await?;
    match row {
        Some(db)
            if db.deleted_at.is_none()
                && db.workspace_id == actor.workspace_id
                && actor.can_see_space(db.space_id) =>
        {
            Ok(db)
        }
        _ => Err(AppError::NotFound),
    }
}

pub async fn load_record(pool: &PgPool, actor: &Actor, id: Uuid) -> AppResult<RecordRow> {
    actor.require_read()?;
    let row: Option<RecordRow> = sqlx::query_as("SELECT * FROM records WHERE id = $1")
        .bind(id)
        .fetch_optional(pool)
        .await?;
    match row {
        Some(rec)
            if rec.deleted_at.is_none()
                && rec.workspace_id == actor.workspace_id
                && actor.can_see_space(rec.space_id) =>
        {
            Ok(rec)
        }
        _ => Err(AppError::NotFound),
    }
}

pub async fn load_file(pool: &PgPool, actor: &Actor, id: Uuid) -> AppResult<FileRow> {
    actor.require_read()?;
    let row: Option<FileRow> = sqlx::query_as("SELECT * FROM files WHERE id = $1")
        .bind(id)
        .fetch_optional(pool)
        .await?;
    match row {
        Some(file)
            if file.deleted_at.is_none()
                && file.workspace_id == actor.workspace_id
                && actor.can_see_space(file.space_id) =>
        {
            Ok(file)
        }
        _ => Err(AppError::NotFound),
    }
}

pub async fn soft_delete_tree(
    tx: &mut Transaction<'_, Postgres>,
    kind: &str,
    id: Uuid,
) -> AppResult<Vec<Uuid>> {
    let mut search_ids = Vec::new();
    let mut stack = vec![(kind.to_string(), id)];
    while let Some((kind, id)) = stack.pop() {
        match kind.as_str() {
            "page" => {
                sqlx::query(
                    "UPDATE pages SET deleted_at = now() WHERE id = $1 AND deleted_at IS NULL",
                )
                .bind(id)
                .execute(&mut **tx)
                .await?;
                search_ids.push(id);
                let pages: Vec<(Uuid,)> = sqlx::query_as(
                    "SELECT id FROM pages WHERE parent_kind = 'page' AND parent_id = $1 AND deleted_at IS NULL",
                )
                .bind(id)
                .fetch_all(&mut **tx)
                .await?;
                let dbs: Vec<(Uuid,)> = sqlx::query_as(
                    "SELECT id FROM databases WHERE parent_kind = 'page' AND parent_id = $1 AND deleted_at IS NULL",
                )
                .bind(id)
                .fetch_all(&mut **tx)
                .await?;
                for (cid,) in pages {
                    stack.push(("page".into(), cid));
                }
                for (cid,) in dbs {
                    stack.push(("database".into(), cid));
                }
            }
            "database" => {
                sqlx::query(
                    "UPDATE databases SET deleted_at = now() WHERE id = $1 AND deleted_at IS NULL",
                )
                .bind(id)
                .execute(&mut **tx)
                .await?;
                let records: Vec<(Uuid,)> = sqlx::query_as(
                    "SELECT id FROM records WHERE database_id = $1 AND deleted_at IS NULL",
                )
                .bind(id)
                .fetch_all(&mut **tx)
                .await?;
                for (cid,) in records {
                    stack.push(("record".into(), cid));
                }
            }
            "record" => {
                sqlx::query(
                    "UPDATE records SET deleted_at = now() WHERE id = $1 AND deleted_at IS NULL",
                )
                .bind(id)
                .execute(&mut **tx)
                .await?;
                search_ids.push(id);
                let pages: Vec<(Uuid,)> = sqlx::query_as(
                    "SELECT id FROM pages WHERE parent_kind = 'record' AND parent_id = $1 AND deleted_at IS NULL",
                )
                .bind(id)
                .fetch_all(&mut **tx)
                .await?;
                let dbs: Vec<(Uuid,)> = sqlx::query_as(
                    "SELECT id FROM databases WHERE parent_kind = 'record' AND parent_id = $1 AND deleted_at IS NULL",
                )
                .bind(id)
                .fetch_all(&mut **tx)
                .await?;
                for (cid,) in pages {
                    stack.push(("page".into(), cid));
                }
                for (cid,) in dbs {
                    stack.push(("database".into(), cid));
                }
            }
            _ => {}
        }
    }
    Ok(search_ids)
}

pub type UserProfile = (String, String, String, String, String);

pub async fn get_user_profile(pool: &PgPool, actor: &Actor) -> AppResult<UserProfile> {
    if actor.actor_type != ActorType::Human {
        return Ok((
            String::new(),
            String::new(),
            String::new(),
            String::new(),
            String::new(),
        ));
    }
    let row: Option<UserProfile> = sqlx::query_as(
        "SELECT full_name, email, phone, job_title, location FROM users WHERE id = $1 AND workspace_id = $2",
    )
    .bind(actor.actor_id)
    .bind(actor.workspace_id)
    .fetch_optional(pool)
    .await?;
    Ok(row.unwrap_or_default())
}

pub async fn update_user_profile(
    pool: &PgPool,
    actor: &Actor,
    full_name: &str,
    email: &str,
    phone: &str,
    job_title: &str,
    location: &str,
) -> AppResult<UserProfile> {
    if actor.actor_type != ActorType::Human {
        return Err(AppError::Forbidden);
    }
    let row: UserProfile = sqlx::query_as(
        "UPDATE users
         SET full_name = $1, email = $2, phone = $3, job_title = $4, location = $5
         WHERE id = $6 AND workspace_id = $7
         RETURNING full_name, email, phone, job_title, location",
    )
    .bind(full_name.trim())
    .bind(email.trim())
    .bind(phone.trim())
    .bind(job_title.trim())
    .bind(location.trim())
    .bind(actor.actor_id)
    .bind(actor.workspace_id)
    .fetch_one(pool)
    .await?;
    Ok(row)
}
