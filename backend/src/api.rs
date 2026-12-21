use axum::body::Body;
use axum::extract::{Multipart, Path, Query, State};
use axum::http::{HeaderMap, StatusCode, header};
use axum::response::{IntoResponse, Response};
use axum::routing::{get, patch, post};
use axum::{Json, Router};
use axum_extra::extract::cookie::{Cookie, CookieJar, SameSite};
use serde::Deserialize;
use serde_json::{Value, json};
use uuid::Uuid;

use crate::AppState;
use crate::auth::{Actor, new_agent_secret};
use crate::error::{AppError, AppResult};
use crate::files;
use crate::markdown;
use crate::models::*;
use crate::search;
use crate::store;

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/health", get(health))
        .route("/v1/auth/login", post(login))
        .route("/v1/auth/logout", post(logout))
        .route("/v1/auth/me", get(me).patch(update_me))
        .route("/v1/search", post(search_handler))
        .route("/v1/spaces", get(list_spaces))
        .route("/v1/spaces/{id}/tree", get(space_tree))
        .route("/v1/pages", post(create_page))
        .route(
            "/v1/pages/{id}",
            get(get_page).patch(update_page).delete(delete_page),
        )
        .route("/v1/databases", get(list_databases).post(create_database))
        .route(
            "/v1/databases/{id}",
            get(get_database)
                .patch(update_database)
                .delete(delete_database),
        )
        .route("/v1/databases/{id}/records", post(create_record))
        .route("/v1/databases/{id}/query", post(query_records))
        .route(
            "/v1/records/{id}",
            get(get_record).patch(update_record).delete(delete_record),
        )
        .route("/v1/files", post(upload_file))
        .route(
            "/v1/files/{id}",
            get(get_file).patch(update_file).delete(delete_file),
        )
        .route("/v1/files/{id}/content", get(file_content))
        .route("/v1/audit", get(audit))
        .route("/v1/admin/spaces", post(admin_create_space))
        .route("/v1/admin/spaces/{id}", patch(admin_rename_space))
        .route(
            "/v1/admin/members",
            get(admin_members).post(admin_add_member),
        )
        .route("/v1/admin/members/{id}/password", post(admin_set_password))
        .route("/v1/admin/keys", get(admin_keys).post(admin_create_key))
        .route("/v1/admin/keys/{id}", patch(admin_update_key))
        .route("/v1/admin/keys/{id}/revoke", post(admin_revoke_key))
        .route(
            "/v1/admin/rewrite",
            get(admin_get_rewrite).put(admin_set_rewrite),
        )
        .route("/mcp", post(crate::mcp::handle))
}

async fn health() -> Json<Value> {
    Json(json!({ "ok": true }))
}

pub async fn authenticate(
    state: &AppState,
    headers: &HeaderMap,
    jar: &CookieJar,
) -> AppResult<(Actor, Option<String>)> {
    if let Some(token) = jar.get("neocean_session").map(|c| c.value().to_string())
        && let Ok(actor) = store::actor_from_session(&state.pool, &token).await
    {
        return Ok((actor, Some(token)));
    }
    if let Some(value) = headers
        .get(header::AUTHORIZATION)
        .and_then(|v| v.to_str().ok())
        && let Some(token) = value.strip_prefix("Bearer ")
    {
        if token.starts_with("nk_") {
            return Ok((store::actor_from_key(&state.pool, token).await?, None));
        }
        return Ok((
            store::actor_from_session(&state.pool, token).await?,
            Some(token.to_string()),
        ));
    }
    Err(AppError::Unauthenticated)
}

fn cookie_secure() -> bool {
    std::env::var("COOKIE_SECURE")
        .map(|v| v != "0")
        .unwrap_or(true)
}

#[derive(Deserialize)]
struct LoginBody {
    userid: String,
    password: String,
}

async fn login(
    State(state): State<AppState>,
    jar: CookieJar,
    Json(body): Json<LoginBody>,
) -> AppResult<impl IntoResponse> {
    let (token, userid, is_admin) = store::login(
        &state.pool,
        body.userid.trim(),
        &body.password,
        &state.dummy_hash,
    )
    .await?;
    let cookie = Cookie::build(("neocean_session", token))
        .http_only(true)
        .secure(cookie_secure())
        .same_site(if cookie_secure() {
            SameSite::None
        } else {
            SameSite::Lax
        })
        .path("/")
        .max_age(time::Duration::days(14))
        .build();
    Ok((
        jar.add(cookie),
        Json(json!({ "userid": userid, "is_admin": is_admin })),
    ))
}

async fn logout(
    State(state): State<AppState>,
    headers: HeaderMap,
    jar: CookieJar,
) -> AppResult<impl IntoResponse> {
    if let Ok((_, Some(token))) = authenticate(&state, &headers, &jar).await {
        store::logout(&state.pool, &token).await?;
    }
    let cookie = Cookie::build(("neocean_session", ""))
        .http_only(true)
        .path("/")
        .max_age(time::Duration::seconds(0))
        .build();
    Ok((jar.add(cookie), StatusCode::NO_CONTENT))
}

async fn me(
    State(state): State<AppState>,
    headers: HeaderMap,
    jar: CookieJar,
) -> AppResult<Json<Value>> {
    let (actor, _) = authenticate(&state, &headers, &jar).await?;
    let (full_name, email, phone, job_title, location) =
        store::get_user_profile(&state.pool, &actor).await?;
    Ok(Json(json!({
        "userid": actor.actor_name,
        "is_admin": actor.is_admin,
        "actor_type": actor.actor_type.as_str(),
        "full_name": full_name,
        "email": email,
        "phone": phone,
        "job_title": job_title,
        "location": location
    })))
}

#[derive(Deserialize)]
struct UpdateProfileBody {
    #[serde(default)]
    full_name: String,
    #[serde(default)]
    email: String,
    #[serde(default)]
    phone: String,
    #[serde(default)]
    job_title: String,
    #[serde(default)]
    location: String,
}

async fn update_me(
    State(state): State<AppState>,
    headers: HeaderMap,
    jar: CookieJar,
    Json(body): Json<UpdateProfileBody>,
) -> AppResult<Json<Value>> {
    let (actor, _) = authenticate(&state, &headers, &jar).await?;
    let (full_name, email, phone, job_title, location) = store::update_user_profile(
        &state.pool,
        &actor,
        &body.full_name,
        &body.email,
        &body.phone,
        &body.job_title,
        &body.location,
    )
    .await?;
    Ok(Json(json!({
        "userid": actor.actor_name,
        "is_admin": actor.is_admin,
        "actor_type": actor.actor_type.as_str(),
        "full_name": full_name,
        "email": email,
        "phone": phone,
        "job_title": job_title,
        "location": location
    })))
}

async fn search_handler(
    State(state): State<AppState>,
    headers: HeaderMap,
    jar: CookieJar,
    Json(body): Json<SearchRequest>,
) -> AppResult<Json<Value>> {
    let (actor, _) = authenticate(&state, &headers, &jar).await?;
    Ok(Json(search::search(&state.pool, &actor, body).await?))
}

async fn list_spaces(
    State(state): State<AppState>,
    headers: HeaderMap,
    jar: CookieJar,
) -> AppResult<Json<Value>> {
    let (actor, _) = authenticate(&state, &headers, &jar).await?;
    Ok(Json(
        json!({ "spaces": store::list_spaces(&state.pool, &actor).await? }),
    ))
}

async fn space_tree(
    State(state): State<AppState>,
    headers: HeaderMap,
    jar: CookieJar,
    Path(id): Path<Uuid>,
) -> AppResult<Json<Value>> {
    let (actor, _) = authenticate(&state, &headers, &jar).await?;
    actor.require_read()?;
    let name = store::require_space(&state.pool, &actor, id).await?;
    let tree = build_tree(&state, id, "space", id).await?;
    let files: Vec<(Uuid, String, String)> = sqlx::query_as(
        "SELECT id, filename, media_type FROM files WHERE space_id = $1 AND deleted_at IS NULL ORDER BY filename",
    )
    .bind(id)
    .fetch_all(&state.pool)
    .await?;
    Ok(Json(json!({
        "space": { "id": id, "name": name },
        "tree": tree,
        "files": files.into_iter().map(|(id, filename, media_type)| json!({"id":id,"filename":filename,"media_type":media_type})).collect::<Vec<_>>()
    })))
}

async fn build_tree(
    state: &AppState,
    space_id: Uuid,
    parent_kind: &str,
    parent_id: Uuid,
) -> AppResult<Vec<TreeNode>> {
    let pages: Vec<(Uuid, String)> = sqlx::query_as(
        "SELECT id, title FROM pages WHERE space_id = $1 AND parent_kind = $2 AND parent_id = $3 AND deleted_at IS NULL ORDER BY title",
    )
    .bind(space_id)
    .bind(parent_kind)
    .bind(parent_id)
    .fetch_all(&state.pool)
    .await?;
    let dbs: Vec<(Uuid, String)> = sqlx::query_as(
        "SELECT id, title FROM databases WHERE space_id = $1 AND parent_kind = $2 AND parent_id = $3 AND deleted_at IS NULL ORDER BY title",
    )
    .bind(space_id)
    .bind(parent_kind)
    .bind(parent_id)
    .fetch_all(&state.pool)
    .await?;
    let mut nodes = Vec::new();
    for (id, title) in pages {
        nodes.push(TreeNode {
            object_type: "page".into(),
            id,
            title,
            children: Box::pin(build_tree(state, space_id, "page", id)).await?,
        });
    }
    for (id, title) in dbs {
        let records: Vec<(Uuid, String)> = sqlx::query_as(
            "SELECT id, title FROM records WHERE database_id = $1 AND deleted_at IS NULL ORDER BY title",
        )
        .bind(id)
        .fetch_all(&state.pool)
        .await?;
        let mut children = Vec::new();
        for (rid, rtitle) in records {
            let nested = Box::pin(build_tree(state, space_id, "record", rid)).await?;
            if !nested.is_empty() {
                children.push(TreeNode {
                    object_type: "record".into(),
                    id: rid,
                    title: rtitle,
                    children: nested,
                });
            }
        }
        nodes.push(TreeNode {
            object_type: "database".into(),
            id,
            title,
            children,
        });
    }
    Ok(nodes)
}

#[derive(Deserialize)]
struct CreatePage {
    space_id: Uuid,
    parent: ParentRef,
    title: String,
    body: Option<String>,
}

async fn create_page(
    State(state): State<AppState>,
    headers: HeaderMap,
    jar: CookieJar,
    Json(body): Json<CreatePage>,
) -> AppResult<Json<Value>> {
    let (actor, _) = authenticate(&state, &headers, &jar).await?;
    actor.require_write()?;
    store::resolve_parent(&state.pool, &actor, body.space_id, &body.parent).await?;
    if body.title.trim().is_empty() {
        return Err(AppError::BadRequest("title is required".into()));
    }
    let id = Uuid::new_v4();
    let text = body.body.unwrap_or_default();
    sqlx::query(
        "INSERT INTO pages (id, workspace_id, tenant_id, space_id, parent_kind, parent_id, title, body, created_by_type, created_by_id, updated_by_type, updated_by_id)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$9,$10)",
    )
    .bind(id)
    .bind(actor.workspace_id)
    .bind(actor.tenant_id)
    .bind(body.space_id)
    .bind(&body.parent.kind)
    .bind(body.parent.id)
    .bind(body.title.trim())
    .bind(&text)
    .bind(actor.actor_type.as_str())
    .bind(actor.actor_id)
    .execute(&state.pool)
    .await?;
    let path = store::parent_path(
        &state.pool,
        body.space_id,
        body.parent.kind.clone(),
        body.parent.id,
    )
    .await?;
    store::upsert_search_doc(
        &state.pool,
        id,
        "page",
        &actor,
        body.space_id,
        id,
        body.title.trim(),
        &text,
        &path,
        false,
    )
    .await?;
    store::log_activity(
        &state.pool,
        &actor,
        body.space_id,
        "created",
        "page",
        id,
        body.title.trim(),
    )
    .await?;
    get_page(State(state), headers, jar, Path(id)).await
}

async fn get_page(
    State(state): State<AppState>,
    headers: HeaderMap,
    jar: CookieJar,
    Path(id): Path<Uuid>,
) -> AppResult<Json<Value>> {
    let (actor, _) = authenticate(&state, &headers, &jar).await?;
    let page = store::load_page(&state.pool, &actor, id).await?;
    page_json(&state, &page).await
}

async fn page_json(state: &AppState, page: &PageRow) -> AppResult<Json<Value>> {
    let space_name = store::space_name(&state.pool, page.space_id).await?;
    let parent_path = store::parent_path(
        &state.pool,
        page.space_id,
        page.parent_kind.clone(),
        page.parent_id,
    )
    .await?;
    let headings: Vec<Value> = markdown::headings(&page.body)
        .into_iter()
        .map(|h| json!({"text": h.text, "anchor": h.anchor, "level": h.level}))
        .collect();
    Ok(Json(json!({
        "id": page.id,
        "space_id": page.space_id,
        "space_name": space_name,
        "title": page.title,
        "body": page.body,
        "parent": { "kind": page.parent_kind, "id": page.parent_id },
        "parent_path": parent_path,
        "headings": headings,
        "children": store::children_of(&state.pool, "page", page.id).await?,
        "provenance": store::provenance(&state.pool, &page.updated_by_type, page.updated_by_id, page.created_at, page.updated_at).await
    })))
}

#[derive(Deserialize)]
struct UpdatePage {
    title: Option<String>,
    body: Option<String>,
    parent: Option<ParentRef>,
}

async fn update_page(
    State(state): State<AppState>,
    headers: HeaderMap,
    jar: CookieJar,
    Path(id): Path<Uuid>,
    Json(body): Json<UpdatePage>,
) -> AppResult<Json<Value>> {
    let (actor, _) = authenticate(&state, &headers, &jar).await?;
    actor.require_write()?;
    let page = store::load_page(&state.pool, &actor, id).await?;
    let title = body.title.unwrap_or(page.title.clone());
    let text = body.body.unwrap_or(page.body.clone());
    let parent = body.parent.unwrap_or(ParentRef {
        kind: page.parent_kind.clone(),
        id: page.parent_id,
    });
    store::resolve_parent(&state.pool, &actor, page.space_id, &parent).await?;
    if store::would_cycle(&state.pool, "page", id, &parent).await? {
        return Err(AppError::Conflict(
            "a parent cannot move under itself or a descendant".into(),
        ));
    }
    sqlx::query(
        "UPDATE pages SET title=$1, body=$2, parent_kind=$3, parent_id=$4, updated_at=now(), updated_by_type=$5, updated_by_id=$6 WHERE id=$7",
    )
    .bind(title.trim())
    .bind(&text)
    .bind(&parent.kind)
    .bind(parent.id)
    .bind(actor.actor_type.as_str())
    .bind(actor.actor_id)
    .bind(id)
    .execute(&state.pool)
    .await?;
    let path = store::parent_path(&state.pool, page.space_id, parent.kind, parent.id).await?;
    store::upsert_search_doc(
        &state.pool,
        id,
        "page",
        &actor,
        page.space_id,
        id,
        title.trim(),
        &text,
        &path,
        false,
    )
    .await?;
    store::log_activity(
        &state.pool,
        &actor,
        page.space_id,
        "updated",
        "page",
        id,
        title.trim(),
    )
    .await?;
    get_page(State(state), headers, jar, Path(id)).await
}

async fn delete_page(
    State(state): State<AppState>,
    headers: HeaderMap,
    jar: CookieJar,
    Path(id): Path<Uuid>,
) -> AppResult<StatusCode> {
    let (actor, _) = authenticate(&state, &headers, &jar).await?;
    actor.require_delete()?;
    let page = store::load_page(&state.pool, &actor, id).await?;
    let mut tx = state.pool.begin().await?;
    let ids = store::soft_delete_tree(&mut tx, "page", id).await?;
    tx.commit().await?;
    store::mark_search_deleted(&state.pool, &ids).await?;
    store::log_activity(
        &state.pool,
        &actor,
        page.space_id,
        "deleted",
        "page",
        id,
        &page.title,
    )
    .await?;
    Ok(StatusCode::NO_CONTENT)
}

#[derive(Deserialize)]
struct ListDbQuery {
    space_id: Option<Uuid>,
}

async fn list_databases(
    State(state): State<AppState>,
    headers: HeaderMap,
    jar: CookieJar,
    Query(q): Query<ListDbQuery>,
) -> AppResult<Json<Value>> {
    let (actor, _) = authenticate(&state, &headers, &jar).await?;
    actor.require_read()?;
    let spaces = actor.allowed_spaces(q.space_id)?;
    let rows: Vec<(Uuid, Uuid, String, String, Uuid)> = if let Some(ids) = spaces {
        sqlx::query_as(
            "SELECT id, space_id, title, parent_kind, parent_id FROM databases WHERE workspace_id=$1 AND deleted_at IS NULL AND space_id = ANY($2) ORDER BY title",
        )
        .bind(actor.workspace_id)
        .bind(&ids)
        .fetch_all(&state.pool)
        .await?
    } else {
        sqlx::query_as(
            "SELECT id, space_id, title, parent_kind, parent_id FROM databases WHERE workspace_id=$1 AND deleted_at IS NULL ORDER BY title",
        )
        .bind(actor.workspace_id)
        .fetch_all(&state.pool)
        .await?
    };
    Ok(Json(json!({
        "databases": rows.into_iter().map(|(id, space_id, title, parent_kind, parent_id)| json!({
            "id": id, "space_id": space_id, "title": title, "parent": {"kind": parent_kind, "id": parent_id}
        })).collect::<Vec<_>>()
    })))
}

#[derive(Deserialize)]
struct CreateDatabase {
    space_id: Uuid,
    parent: ParentRef,
    title: String,
    properties: Option<Vec<PropertyDef>>,
}

async fn create_database(
    State(state): State<AppState>,
    headers: HeaderMap,
    jar: CookieJar,
    Json(body): Json<CreateDatabase>,
) -> AppResult<Json<Value>> {
    let (actor, _) = authenticate(&state, &headers, &jar).await?;
    actor.require_write()?;
    store::resolve_parent(&state.pool, &actor, body.space_id, &body.parent).await?;
    let properties = body.properties.unwrap_or_else(|| {
        vec![PropertyDef {
            id: "title".into(),
            name: "Title".into(),
            kind: "title".into(),
            options: vec![],
            target_database_id: None,
        }]
    });
    validate_properties(&state, body.space_id, &properties).await?;
    let id = Uuid::new_v4();
    sqlx::query(
        "INSERT INTO databases (id, workspace_id, tenant_id, space_id, parent_kind, parent_id, title, properties, created_by_type, created_by_id, updated_by_type, updated_by_id)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$9,$10)",
    )
    .bind(id)
    .bind(actor.workspace_id)
    .bind(actor.tenant_id)
    .bind(body.space_id)
    .bind(&body.parent.kind)
    .bind(body.parent.id)
    .bind(body.title.trim())
    .bind(serde_json::to_value(&properties).unwrap())
    .bind(actor.actor_type.as_str())
    .bind(actor.actor_id)
    .execute(&state.pool)
    .await?;
    store::log_activity(
        &state.pool,
        &actor,
        body.space_id,
        "created",
        "database",
        id,
        body.title.trim(),
    )
    .await?;
    get_database(
        State(state),
        headers,
        jar,
        Path(id),
        Query(IncludeRecords {
            include_records: None,
        }),
    )
    .await
}

async fn validate_properties(
    state: &AppState,
    space_id: Uuid,
    properties: &[PropertyDef],
) -> AppResult<()> {
    let allowed = [
        "title",
        "text",
        "number",
        "select",
        "multi_select",
        "date",
        "checkbox",
        "url",
        "relation",
    ];
    for prop in properties {
        if !allowed.contains(&prop.kind.as_str()) {
            return Err(AppError::BadRequest(format!(
                "unknown property type {}",
                prop.kind
            )));
        }
        if prop.kind == "relation" {
            let target = prop
                .target_database_id
                .ok_or_else(|| AppError::BadRequest("relation needs target_database_id".into()))?;
            let row: Option<(Uuid,)> =
                sqlx::query_as("SELECT space_id FROM databases WHERE id=$1 AND deleted_at IS NULL")
                    .bind(target)
                    .fetch_optional(&state.pool)
                    .await?;
            match row {
                Some((sid,)) if sid == space_id => {}
                _ => {
                    return Err(AppError::BadRequest(
                        "relation target must be a database in the same space".into(),
                    ));
                }
            }
        }
    }
    Ok(())
}

#[derive(Deserialize)]
struct IncludeRecords {
    include_records: Option<bool>,
}

async fn get_database(
    State(state): State<AppState>,
    headers: HeaderMap,
    jar: CookieJar,
    Path(id): Path<Uuid>,
    Query(q): Query<IncludeRecords>,
) -> AppResult<Json<Value>> {
    let (actor, _) = authenticate(&state, &headers, &jar).await?;
    let db = store::load_database(&state.pool, &actor, id).await?;
    database_json(&state, &db, q.include_records.unwrap_or(false)).await
}

async fn database_json(
    state: &AppState,
    db: &DatabaseRow,
    include_records: bool,
) -> AppResult<Json<Value>> {
    let mut value = json!({
        "id": db.id,
        "space_id": db.space_id,
        "space_name": store::space_name(&state.pool, db.space_id).await?,
        "title": db.title,
        "properties": db.properties,
        "parent": { "kind": db.parent_kind, "id": db.parent_id },
        "parent_path": store::parent_path(&state.pool, db.space_id, db.parent_kind.clone(), db.parent_id).await?,
        "children": store::children_of(&state.pool, "database", db.id).await?,
        "provenance": store::provenance(&state.pool, &db.updated_by_type, db.updated_by_id, db.created_at, db.updated_at).await
    });
    if include_records {
        value["records"] = json!(load_records(state, db.id).await?);
    }
    Ok(Json(value))
}

async fn load_records(state: &AppState, database_id: Uuid) -> AppResult<Vec<Value>> {
    let rows: Vec<RecordRow> = sqlx::query_as(
        "SELECT * FROM records WHERE database_id=$1 AND deleted_at IS NULL ORDER BY title",
    )
    .bind(database_id)
    .fetch_all(&state.pool)
    .await?;
    Ok(rows
        .into_iter()
        .map(|r| json!({"id": r.id, "title": r.title, "properties": r.properties}))
        .collect())
}

#[derive(Deserialize)]
struct UpdateDatabase {
    title: Option<String>,
    properties: Option<Vec<PropertyDef>>,
    parent: Option<ParentRef>,
}

async fn update_database(
    State(state): State<AppState>,
    headers: HeaderMap,
    jar: CookieJar,
    Path(id): Path<Uuid>,
    Json(body): Json<UpdateDatabase>,
) -> AppResult<Json<Value>> {
    let (actor, _) = authenticate(&state, &headers, &jar).await?;
    actor.require_write()?;
    let db = store::load_database(&state.pool, &actor, id).await?;
    let title = body.title.unwrap_or(db.title.clone());
    if let Some(props) = body.properties.as_ref() {
        validate_properties(&state, db.space_id, props).await?;
    }
    let properties = body
        .properties
        .as_ref()
        .map(|p| serde_json::to_value(p).unwrap())
        .unwrap_or(db.properties.clone());
    let parent = body.parent.unwrap_or(ParentRef {
        kind: db.parent_kind.clone(),
        id: db.parent_id,
    });
    store::resolve_parent(&state.pool, &actor, db.space_id, &parent).await?;
    if store::would_cycle(&state.pool, "database", id, &parent).await? {
        return Err(AppError::Conflict(
            "a parent cannot move under itself or a descendant".into(),
        ));
    }
    sqlx::query("UPDATE databases SET title=$1, properties=$2, parent_kind=$3, parent_id=$4, updated_at=now(), updated_by_type=$5, updated_by_id=$6 WHERE id=$7")
        .bind(title.trim())
        .bind(&properties)
        .bind(&parent.kind)
        .bind(parent.id)
        .bind(actor.actor_type.as_str())
        .bind(actor.actor_id)
        .bind(id)
        .execute(&state.pool)
        .await?;
    store::log_activity(
        &state.pool,
        &actor,
        db.space_id,
        "updated",
        "database",
        id,
        title.trim(),
    )
    .await?;
    get_database(
        State(state),
        headers,
        jar,
        Path(id),
        Query(IncludeRecords {
            include_records: Some(true),
        }),
    )
    .await
}

async fn delete_database(
    State(state): State<AppState>,
    headers: HeaderMap,
    jar: CookieJar,
    Path(id): Path<Uuid>,
) -> AppResult<StatusCode> {
    let (actor, _) = authenticate(&state, &headers, &jar).await?;
    actor.require_delete()?;
    let db = store::load_database(&state.pool, &actor, id).await?;
    let mut tx = state.pool.begin().await?;
    let ids = store::soft_delete_tree(&mut tx, "database", id).await?;
    tx.commit().await?;
    store::mark_search_deleted(&state.pool, &ids).await?;
    store::log_activity(
        &state.pool,
        &actor,
        db.space_id,
        "deleted",
        "database",
        id,
        &db.title,
    )
    .await?;
    Ok(StatusCode::NO_CONTENT)
}

#[derive(Deserialize)]
struct CreateRecord {
    properties: Value,
}

async fn create_record(
    State(state): State<AppState>,
    headers: HeaderMap,
    jar: CookieJar,
    Path(id): Path<Uuid>,
    Json(body): Json<CreateRecord>,
) -> AppResult<Json<Value>> {
    let (actor, _) = authenticate(&state, &headers, &jar).await?;
    actor.require_write()?;
    let db = store::load_database(&state.pool, &actor, id).await?;
    let rec_id = Uuid::new_v4();
    let title = store::record_title(&body.properties);
    sqlx::query(
        "INSERT INTO records (id, workspace_id, tenant_id, space_id, database_id, title, properties, created_by_type, created_by_id, updated_by_type, updated_by_id)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$8,$9)",
    )
    .bind(rec_id)
    .bind(actor.workspace_id)
    .bind(actor.tenant_id)
    .bind(db.space_id)
    .bind(db.id)
    .bind(&title)
    .bind(&body.properties)
    .bind(actor.actor_type.as_str())
    .bind(actor.actor_id)
    .execute(&state.pool)
    .await?;
    let mut path = store::parent_path(
        &state.pool,
        db.space_id,
        db.parent_kind.clone(),
        db.parent_id,
    )
    .await?;
    path.push(db.title.clone());
    store::upsert_search_doc(
        &state.pool,
        rec_id,
        "record",
        &actor,
        db.space_id,
        db.id,
        &title,
        &store::record_body(&body.properties),
        &path,
        false,
    )
    .await?;
    store::log_activity(
        &state.pool,
        &actor,
        db.space_id,
        "created",
        "record",
        rec_id,
        &title,
    )
    .await?;
    get_record(State(state), headers, jar, Path(rec_id)).await
}

#[derive(Deserialize)]
struct QueryRecords {
    filter: Option<Value>,
    prompt: Option<String>,
    limit: Option<i64>,
}

async fn query_records(
    State(state): State<AppState>,
    headers: HeaderMap,
    jar: CookieJar,
    Path(id): Path<Uuid>,
    Json(body): Json<QueryRecords>,
) -> AppResult<Json<Value>> {
    let (actor, _) = authenticate(&state, &headers, &jar).await?;
    let db = store::load_database(&state.pool, &actor, id).await?;
    let mut records = load_records(&state, db.id).await?;
    if let Some(filter) = body.filter.as_ref().and_then(|v| v.as_object()) {
        records.retain(|rec| {
            filter
                .iter()
                .all(|(k, v)| rec["properties"].get(k) == Some(v))
        });
    }
    if let Some(prompt) = body.prompt.as_ref() {
        let p = prompt.to_lowercase();
        records.retain(|rec| rec.to_string().to_lowercase().contains(&p));
    }
    let limit = body.limit.unwrap_or(50) as usize;
    records.truncate(limit);
    Ok(Json(json!({ "records": records })))
}

async fn get_record(
    State(state): State<AppState>,
    headers: HeaderMap,
    jar: CookieJar,
    Path(id): Path<Uuid>,
) -> AppResult<Json<Value>> {
    let (actor, _) = authenticate(&state, &headers, &jar).await?;
    let rec = store::load_record(&state.pool, &actor, id).await?;
    let db = store::load_database(&state.pool, &actor, rec.database_id).await?;
    let attachments: Vec<(Uuid, String)> = sqlx::query_as(
        "SELECT id, filename FROM files WHERE attach_kind='record' AND attach_id=$1 AND deleted_at IS NULL",
    )
    .bind(id)
    .fetch_all(&state.pool)
    .await?;
    let mut parent_path = store::parent_path(
        &state.pool,
        rec.space_id,
        db.parent_kind.clone(),
        db.parent_id,
    )
    .await?;
    parent_path.push(db.title.clone());
    Ok(Json(json!({
        "id": rec.id,
        "database_id": rec.database_id,
        "space_id": rec.space_id,
        "space_name": store::space_name(&state.pool, rec.space_id).await?,
        "title": rec.title,
        "properties": rec.properties,
        "schema": db.properties,
        "parent_path": parent_path,
        "children": store::children_of(&state.pool, "record", rec.id).await?,
        "attachments": attachments.into_iter().map(|(id, filename)| json!({"id":id,"filename":filename})).collect::<Vec<_>>(),
        "provenance": store::provenance(&state.pool, &rec.updated_by_type, rec.updated_by_id, rec.created_at, rec.updated_at).await
    })))
}

#[derive(Deserialize)]
struct UpdateRecord {
    properties: Value,
}

async fn update_record(
    State(state): State<AppState>,
    headers: HeaderMap,
    jar: CookieJar,
    Path(id): Path<Uuid>,
    Json(body): Json<UpdateRecord>,
) -> AppResult<Json<Value>> {
    let (actor, _) = authenticate(&state, &headers, &jar).await?;
    actor.require_write()?;
    let rec = store::load_record(&state.pool, &actor, id).await?;
    let mut merged = rec.properties.clone();
    if let (Some(dst), Some(src)) = (merged.as_object_mut(), body.properties.as_object()) {
        for (k, v) in src {
            dst.insert(k.clone(), v.clone());
        }
    }
    let title = store::record_title(&merged);
    sqlx::query("UPDATE records SET title=$1, properties=$2, updated_at=now(), updated_by_type=$3, updated_by_id=$4 WHERE id=$5")
        .bind(&title)
        .bind(&merged)
        .bind(actor.actor_type.as_str())
        .bind(actor.actor_id)
        .bind(id)
        .execute(&state.pool)
        .await?;
    let db = store::load_database(&state.pool, &actor, rec.database_id).await?;
    let mut path =
        store::parent_path(&state.pool, rec.space_id, db.parent_kind, db.parent_id).await?;
    path.push(db.title);
    store::upsert_search_doc(
        &state.pool,
        id,
        "record",
        &actor,
        rec.space_id,
        rec.database_id,
        &title,
        &store::record_body(&merged),
        &path,
        false,
    )
    .await?;
    store::log_activity(
        &state.pool,
        &actor,
        rec.space_id,
        "updated",
        "record",
        id,
        &title,
    )
    .await?;
    get_record(State(state), headers, jar, Path(id)).await
}

async fn delete_record(
    State(state): State<AppState>,
    headers: HeaderMap,
    jar: CookieJar,
    Path(id): Path<Uuid>,
) -> AppResult<StatusCode> {
    let (actor, _) = authenticate(&state, &headers, &jar).await?;
    actor.require_delete()?;
    let rec = store::load_record(&state.pool, &actor, id).await?;
    let mut tx = state.pool.begin().await?;
    let ids = store::soft_delete_tree(&mut tx, "record", id).await?;
    tx.commit().await?;
    store::mark_search_deleted(&state.pool, &ids).await?;
    store::log_activity(
        &state.pool,
        &actor,
        rec.space_id,
        "deleted",
        "record",
        id,
        &rec.title,
    )
    .await?;
    Ok(StatusCode::NO_CONTENT)
}

async fn upload_file(
    State(state): State<AppState>,
    headers: HeaderMap,
    jar: CookieJar,
    mut multipart: Multipart,
) -> AppResult<Json<Value>> {
    let (actor, _) = authenticate(&state, &headers, &jar).await?;
    actor.require_write()?;
    let mut space_id = None;
    let mut attach_kind = None;
    let mut attach_id = None;
    let mut filename = None;
    let mut media_type = None;
    let mut bytes = None;
    while let Some(field) = multipart
        .next_field()
        .await
        .map_err(|e| AppError::BadRequest(e.to_string()))?
    {
        let name = field.name().unwrap_or("").to_string();
        match name.as_str() {
            "space_id" => {
                space_id = Uuid::parse_str(
                    &field
                        .text()
                        .await
                        .map_err(|e| AppError::BadRequest(e.to_string()))?,
                )
                .ok()
            }
            "attach_kind" => {
                attach_kind = Some(
                    field
                        .text()
                        .await
                        .map_err(|e| AppError::BadRequest(e.to_string()))?,
                )
            }
            "attach_id" => {
                attach_id = Uuid::parse_str(
                    &field
                        .text()
                        .await
                        .map_err(|e| AppError::BadRequest(e.to_string()))?,
                )
                .ok()
            }
            "file" => {
                filename = field.file_name().map(|s| s.to_string());
                media_type = field.content_type().map(|s| s.to_string());
                bytes = Some(
                    field
                        .bytes()
                        .await
                        .map_err(|e| AppError::BadRequest(e.to_string()))?,
                );
            }
            _ => {}
        }
    }
    let space_id = space_id.ok_or_else(|| AppError::BadRequest("space_id is required".into()))?;
    store::require_space(&state.pool, &actor, space_id).await?;
    let bytes = bytes.ok_or_else(|| AppError::BadRequest("file is required".into()))?;
    let filename = filename.unwrap_or_else(|| "upload".into());
    let media_type = files::guess_media_type(
        &filename,
        media_type.as_deref().unwrap_or("application/octet-stream"),
    );
    if let (Some(kind), Some(aid)) = (attach_kind.as_deref(), attach_id) {
        match kind {
            "page" => {
                store::load_page(&state.pool, &actor, aid).await?;
            }
            "record" => {
                store::load_record(&state.pool, &actor, aid).await?;
            }
            _ => {
                return Err(AppError::BadRequest(
                    "attach_kind must be page or record".into(),
                ));
            }
        }
    }
    let id = Uuid::new_v4();
    let key = id.to_string();
    files::store_blob(&key, &bytes).await?;
    let (extracted, ok) = files::extract_text(&filename, &media_type, &bytes);
    sqlx::query(
        "INSERT INTO files (id, workspace_id, tenant_id, space_id, filename, media_type, size_bytes, storage_key, extracted_text, extraction_ok, attach_kind, attach_id, created_by_type, created_by_id, updated_by_type, updated_by_id)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$13,$14)",
    )
    .bind(id)
    .bind(actor.workspace_id)
    .bind(actor.tenant_id)
    .bind(space_id)
    .bind(&filename)
    .bind(&media_type)
    .bind(bytes.len() as i64)
    .bind(&key)
    .bind(&extracted)
    .bind(ok)
    .bind(&attach_kind)
    .bind(attach_id)
    .bind(actor.actor_type.as_str())
    .bind(actor.actor_id)
    .execute(&state.pool)
    .await?;
    store::upsert_search_doc(
        &state.pool,
        id,
        "file",
        &actor,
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
        &actor,
        space_id,
        "created",
        "file",
        id,
        &filename,
    )
    .await?;
    get_file(State(state), headers, jar, Path(id)).await
}

async fn get_file(
    State(state): State<AppState>,
    headers: HeaderMap,
    jar: CookieJar,
    Path(id): Path<Uuid>,
) -> AppResult<Json<Value>> {
    let (actor, _) = authenticate(&state, &headers, &jar).await?;
    let file = store::load_file(&state.pool, &actor, id).await?;
    Ok(Json(json!({
        "id": file.id,
        "space_id": file.space_id,
        "space_name": store::space_name(&state.pool, file.space_id).await?,
        "filename": file.filename,
        "media_type": file.media_type,
        "size_bytes": file.size_bytes,
        "extracted_text": file.extracted_text,
        "extraction_ok": file.extraction_ok,
        "attach_kind": file.attach_kind,
        "attach_id": file.attach_id,
        "provenance": store::provenance(&state.pool, &file.updated_by_type, file.updated_by_id, file.created_at, file.updated_at).await
    })))
}

async fn file_content(
    State(state): State<AppState>,
    headers: HeaderMap,
    jar: CookieJar,
    Path(id): Path<Uuid>,
) -> AppResult<Response> {
    let (actor, _) = authenticate(&state, &headers, &jar).await?;
    let file = store::load_file(&state.pool, &actor, id).await?;
    let bytes = files::read_blob(&file.storage_key).await?;
    let mut response = Response::new(Body::from(bytes));
    response.headers_mut().insert(
        header::CONTENT_TYPE,
        file.media_type
            .parse()
            .unwrap_or(header::HeaderValue::from_static("application/octet-stream")),
    );
    let disposition = format!(
        "attachment; filename=\"{}\"",
        file.filename.replace('"', "")
    );
    response
        .headers_mut()
        .insert(header::CONTENT_DISPOSITION, disposition.parse().unwrap());
    Ok(response)
}

#[derive(Deserialize)]
struct UpdateFile {
    filename: String,
}

async fn update_file(
    State(state): State<AppState>,
    headers: HeaderMap,
    jar: CookieJar,
    Path(id): Path<Uuid>,
    Json(body): Json<UpdateFile>,
) -> AppResult<Json<Value>> {
    let (actor, _) = authenticate(&state, &headers, &jar).await?;
    actor.require_write()?;
    let file = store::load_file(&state.pool, &actor, id).await?;
    sqlx::query("UPDATE files SET filename=$1, updated_at=now(), updated_by_type=$2, updated_by_id=$3 WHERE id=$4")
        .bind(body.filename.trim())
        .bind(actor.actor_type.as_str())
        .bind(actor.actor_id)
        .bind(id)
        .execute(&state.pool)
        .await?;
    store::upsert_search_doc(
        &state.pool,
        id,
        "file",
        &actor,
        file.space_id,
        file.space_id,
        body.filename.trim(),
        file.extracted_text.as_deref().unwrap_or(""),
        &[],
        false,
    )
    .await?;
    store::log_activity(
        &state.pool,
        &actor,
        file.space_id,
        "updated",
        "file",
        id,
        body.filename.trim(),
    )
    .await?;
    get_file(State(state), headers, jar, Path(id)).await
}

async fn delete_file(
    State(state): State<AppState>,
    headers: HeaderMap,
    jar: CookieJar,
    Path(id): Path<Uuid>,
) -> AppResult<StatusCode> {
    let (actor, _) = authenticate(&state, &headers, &jar).await?;
    actor.require_delete()?;
    let file = store::load_file(&state.pool, &actor, id).await?;
    sqlx::query("UPDATE files SET deleted_at=now() WHERE id=$1")
        .bind(id)
        .execute(&state.pool)
        .await?;
    store::mark_search_deleted(&state.pool, &[id]).await?;
    store::log_activity(
        &state.pool,
        &actor,
        file.space_id,
        "deleted",
        "file",
        id,
        &file.filename,
    )
    .await?;
    Ok(StatusCode::NO_CONTENT)
}

#[derive(Deserialize)]
struct AuditQuery {
    space_id: Option<Uuid>,
    actor_type: Option<String>,
    object_type: Option<String>,
    limit: Option<i64>,
    offset: Option<i64>,
}

async fn audit(
    State(state): State<AppState>,
    headers: HeaderMap,
    jar: CookieJar,
    Query(q): Query<AuditQuery>,
) -> AppResult<Json<Value>> {
    let (actor, _) = authenticate(&state, &headers, &jar).await?;
    if actor.actor_type != crate::auth::ActorType::Human {
        return Err(AppError::Forbidden);
    }
    let limit = q.limit.unwrap_or(50).clamp(1, 200);
    let offset = q.offset.unwrap_or(0).max(0);
    #[allow(clippy::type_complexity)]
    let rows: Vec<(Uuid, chrono::DateTime<chrono::Utc>, String, String, String, String, Uuid, String, Option<Uuid>)> = sqlx::query_as(
        "SELECT id, created_at, actor_type, actor_name, action, object_type, object_id, object_title, space_id
         FROM activity WHERE workspace_id=$1
           AND ($2::uuid IS NULL OR space_id=$2)
           AND ($3::text IS NULL OR actor_type=$3)
           AND ($4::text IS NULL OR object_type=$4)
         ORDER BY created_at DESC LIMIT $5 OFFSET $6",
    )
    .bind(actor.workspace_id)
    .bind(q.space_id)
    .bind(q.actor_type)
    .bind(q.object_type)
    .bind(limit)
    .bind(offset)
    .fetch_all(&state.pool)
    .await?;
    let mut events = Vec::new();
    for (
        id,
        created_at,
        actor_type,
        actor_name,
        action,
        object_type,
        object_id,
        object_title,
        space_id,
    ) in rows
    {
        let space_name = if let Some(sid) = space_id {
            store::space_name(&state.pool, sid)
                .await
                .unwrap_or_default()
        } else {
            String::new()
        };
        events.push(json!({
            "id": id, "created_at": created_at, "actor_type": actor_type, "actor_name": actor_name,
            "action": action, "object_type": object_type, "object_id": object_id, "object_title": object_title,
            "space_id": space_id, "space_name": space_name
        }));
    }
    Ok(Json(json!({ "events": events })))
}

#[derive(Deserialize)]
struct NameBody {
    name: String,
}

async fn admin_create_space(
    State(state): State<AppState>,
    headers: HeaderMap,
    jar: CookieJar,
    Json(body): Json<NameBody>,
) -> AppResult<Json<Value>> {
    let (actor, _) = authenticate(&state, &headers, &jar).await?;
    actor.require_admin()?;
    let id = Uuid::new_v4();
    sqlx::query("INSERT INTO spaces (id, workspace_id, tenant_id, name) VALUES ($1,$2,$3,$4)")
        .bind(id)
        .bind(actor.workspace_id)
        .bind(actor.tenant_id)
        .bind(body.name.trim())
        .execute(&state.pool)
        .await
        .map_err(|e| match e {
            sqlx::Error::Database(db) if db.constraint().is_some() => {
                AppError::Conflict("space name already exists".into())
            }
            other => other.into(),
        })?;
    Ok(Json(json!({ "id": id, "name": body.name.trim() })))
}

async fn admin_rename_space(
    State(state): State<AppState>,
    headers: HeaderMap,
    jar: CookieJar,
    Path(id): Path<Uuid>,
    Json(body): Json<NameBody>,
) -> AppResult<Json<Value>> {
    let (actor, _) = authenticate(&state, &headers, &jar).await?;
    actor.require_admin()?;
    store::require_space(&state.pool, &actor, id).await?;
    sqlx::query("UPDATE spaces SET name=$1 WHERE id=$2")
        .bind(body.name.trim())
        .bind(id)
        .execute(&state.pool)
        .await?;
    Ok(Json(json!({ "id": id, "name": body.name.trim() })))
}

async fn admin_members(
    State(state): State<AppState>,
    headers: HeaderMap,
    jar: CookieJar,
) -> AppResult<Json<Value>> {
    let (actor, _) = authenticate(&state, &headers, &jar).await?;
    actor.require_admin()?;
    let rows: Vec<(Uuid, String, bool, chrono::DateTime<chrono::Utc>)> =
        sqlx::query_as("SELECT id, userid, is_admin, created_at FROM users WHERE workspace_id=$1 ORDER BY created_at")
            .bind(actor.workspace_id).fetch_all(&state.pool).await?;
    Ok(Json(
        json!({ "members": rows.into_iter().map(|(id, userid, is_admin, created_at)| json!({"id":id,"userid":userid,"is_admin":is_admin,"created_at":created_at})).collect::<Vec<_>>() }),
    ))
}

#[derive(Deserialize)]
struct MemberBody {
    userid: String,
    password: String,
}

async fn admin_add_member(
    State(state): State<AppState>,
    headers: HeaderMap,
    jar: CookieJar,
    Json(body): Json<MemberBody>,
) -> AppResult<Json<Value>> {
    let (actor, _) = authenticate(&state, &headers, &jar).await?;
    actor.require_admin()?;
    if body.userid.trim().is_empty() || body.password.is_empty() {
        return Err(AppError::BadRequest(
            "userid and password are required".into(),
        ));
    }
    let hash = crate::auth::hash_password(&body.password)?;
    let id = Uuid::new_v4();
    sqlx::query("INSERT INTO users (id, workspace_id, tenant_id, userid, password_hash, is_admin) VALUES ($1,$2,$3,$4,$5,false)")
        .bind(id).bind(actor.workspace_id).bind(actor.tenant_id).bind(body.userid.trim()).bind(hash)
        .execute(&state.pool).await
        .map_err(|e| match e {
            sqlx::Error::Database(db) if db.constraint().is_some() => AppError::Conflict("userid already exists".into()),
            other => other.into(),
        })?;
    Ok(Json(json!({ "id": id, "userid": body.userid.trim() })))
}

#[derive(Deserialize)]
struct PasswordBody {
    password: String,
}

async fn admin_set_password(
    State(state): State<AppState>,
    headers: HeaderMap,
    jar: CookieJar,
    Path(id): Path<Uuid>,
    Json(body): Json<PasswordBody>,
) -> AppResult<StatusCode> {
    let (actor, _) = authenticate(&state, &headers, &jar).await?;
    actor.require_admin()?;
    let hash = crate::auth::hash_password(&body.password)?;
    let result = sqlx::query("UPDATE users SET password_hash=$1 WHERE id=$2 AND workspace_id=$3")
        .bind(hash)
        .bind(id)
        .bind(actor.workspace_id)
        .execute(&state.pool)
        .await?;
    if result.rows_affected() == 0 {
        return Err(AppError::NotFound);
    }
    sqlx::query("DELETE FROM sessions WHERE user_id=$1")
        .bind(id)
        .execute(&state.pool)
        .await?;
    Ok(StatusCode::NO_CONTENT)
}

async fn admin_keys(
    State(state): State<AppState>,
    headers: HeaderMap,
    jar: CookieJar,
) -> AppResult<Json<Value>> {
    let (actor, _) = authenticate(&state, &headers, &jar).await?;
    actor.require_admin()?;
    #[allow(clippy::type_complexity)]
    let rows: Vec<(Uuid, String, String, bool, bool, bool, chrono::DateTime<chrono::Utc>, Option<chrono::DateTime<chrono::Utc>>)> =
        sqlx::query_as("SELECT id, name, prefix, can_read, can_write, can_delete, created_at, revoked_at FROM agent_keys WHERE workspace_id=$1 ORDER BY created_at")
            .bind(actor.workspace_id).fetch_all(&state.pool).await?;
    let mut keys = Vec::new();
    for (id, name, prefix, can_read, can_write, can_delete, created_at, revoked_at) in rows {
        let spaces: Vec<(Uuid,)> =
            sqlx::query_as("SELECT space_id FROM agent_key_spaces WHERE key_id=$1")
                .bind(id)
                .fetch_all(&state.pool)
                .await?;
        keys.push(json!({
            "id": id, "name": name, "prefix": prefix, "can_read": can_read, "can_write": can_write, "can_delete": can_delete,
            "space_ids": spaces.into_iter().map(|s| s.0).collect::<Vec<_>>(),
            "created_at": created_at, "revoked_at": revoked_at
        }));
    }
    Ok(Json(json!({ "keys": keys })))
}

#[derive(Deserialize)]
struct KeyBody {
    name: String,
    space_ids: Vec<Uuid>,
    can_read: bool,
    can_write: bool,
    can_delete: bool,
}

async fn admin_create_key(
    State(state): State<AppState>,
    headers: HeaderMap,
    jar: CookieJar,
    Json(body): Json<KeyBody>,
) -> AppResult<Json<Value>> {
    let (actor, _) = authenticate(&state, &headers, &jar).await?;
    actor.require_admin()?;
    let (secret, prefix, hash) = new_agent_secret();
    let id = Uuid::new_v4();
    sqlx::query("INSERT INTO agent_keys (id, workspace_id, tenant_id, name, prefix, secret_hash, can_read, can_write, can_delete) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)")
        .bind(id).bind(actor.workspace_id).bind(actor.tenant_id).bind(body.name.trim()).bind(&prefix).bind(hash)
        .bind(body.can_read).bind(body.can_write).bind(body.can_delete)
        .execute(&state.pool).await?;
    for space_id in &body.space_ids {
        store::require_space(&state.pool, &actor, *space_id).await?;
        sqlx::query("INSERT INTO agent_key_spaces (key_id, space_id) VALUES ($1,$2)")
            .bind(id)
            .bind(space_id)
            .execute(&state.pool)
            .await?;
    }
    Ok(Json(json!({
        "id": id, "name": body.name.trim(), "prefix": prefix, "secret": secret,
        "space_ids": body.space_ids, "can_read": body.can_read, "can_write": body.can_write, "can_delete": body.can_delete
    })))
}

#[derive(Deserialize)]
struct KeyPatch {
    name: Option<String>,
    space_ids: Option<Vec<Uuid>>,
    can_read: Option<bool>,
    can_write: Option<bool>,
    can_delete: Option<bool>,
}

async fn admin_update_key(
    State(state): State<AppState>,
    headers: HeaderMap,
    jar: CookieJar,
    Path(id): Path<Uuid>,
    Json(body): Json<KeyPatch>,
) -> AppResult<Json<Value>> {
    let (actor, _) = authenticate(&state, &headers, &jar).await?;
    actor.require_admin()?;
    sqlx::query("UPDATE agent_keys SET name=COALESCE($1,name), can_read=COALESCE($2,can_read), can_write=COALESCE($3,can_write), can_delete=COALESCE($4,can_delete) WHERE id=$5 AND workspace_id=$6")
        .bind(body.name.as_deref()).bind(body.can_read).bind(body.can_write).bind(body.can_delete).bind(id).bind(actor.workspace_id)
        .execute(&state.pool).await?;
    if let Some(space_ids) = body.space_ids {
        sqlx::query("DELETE FROM agent_key_spaces WHERE key_id=$1")
            .bind(id)
            .execute(&state.pool)
            .await?;
        for space_id in space_ids {
            store::require_space(&state.pool, &actor, space_id).await?;
            sqlx::query("INSERT INTO agent_key_spaces (key_id, space_id) VALUES ($1,$2)")
                .bind(id)
                .bind(space_id)
                .execute(&state.pool)
                .await?;
        }
    }
    admin_keys(State(state), headers, jar).await
}

async fn admin_revoke_key(
    State(state): State<AppState>,
    headers: HeaderMap,
    jar: CookieJar,
    Path(id): Path<Uuid>,
) -> AppResult<StatusCode> {
    let (actor, _) = authenticate(&state, &headers, &jar).await?;
    actor.require_admin()?;
    sqlx::query("UPDATE agent_keys SET revoked_at=now() WHERE id=$1 AND workspace_id=$2")
        .bind(id)
        .bind(actor.workspace_id)
        .execute(&state.pool)
        .await?;
    Ok(StatusCode::NO_CONTENT)
}

async fn admin_get_rewrite(
    State(state): State<AppState>,
    headers: HeaderMap,
    jar: CookieJar,
) -> AppResult<Json<Value>> {
    let (actor, _) = authenticate(&state, &headers, &jar).await?;
    actor.require_admin()?;
    let (provider, ..) = store::settings(&state.pool, actor.workspace_id).await?;
    Ok(Json(rewrite_json(&provider)))
}

#[derive(Deserialize)]
struct RewriteBody {
    provider: String,
}

async fn admin_set_rewrite(
    State(state): State<AppState>,
    headers: HeaderMap,
    jar: CookieJar,
    Json(body): Json<RewriteBody>,
) -> AppResult<Json<Value>> {
    let (actor, _) = authenticate(&state, &headers, &jar).await?;
    actor.require_admin()?;
    if body.provider != "deepinfra" && body.provider != "groq" {
        return Err(AppError::BadRequest(
            "provider must be deepinfra or groq".into(),
        ));
    }
    sqlx::query("UPDATE settings SET rewrite_provider=$1 WHERE workspace_id=$2")
        .bind(&body.provider)
        .bind(actor.workspace_id)
        .execute(&state.pool)
        .await?;
    Ok(Json(rewrite_json(&body.provider)))
}

fn rewrite_json(provider: &str) -> Value {
    if provider == "groq" {
        json!({ "provider": "groq", "model": "openai/gpt-oss-20b" })
    } else {
        json!({ "provider": "deepinfra", "model": "Qwen/Qwen3.5-9B" })
    }
}
