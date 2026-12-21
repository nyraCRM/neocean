use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use uuid::Uuid;

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct ParentRef {
    pub kind: String,
    pub id: Uuid,
}

#[derive(Clone, Debug, Serialize)]
pub struct Provenance {
    pub actor_type: String,
    pub actor_id: Uuid,
    pub actor_name: String,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct PropertyDef {
    pub id: String,
    pub name: String,
    #[serde(rename = "type")]
    pub kind: String,
    #[serde(default)]
    pub options: Vec<String>,
    #[serde(default)]
    pub target_database_id: Option<Uuid>,
}

#[derive(Clone, Debug, Serialize)]
pub struct TreeNode {
    pub object_type: String,
    pub id: Uuid,
    pub title: String,
    pub children: Vec<TreeNode>,
}

#[derive(Clone, Debug, Serialize)]
pub struct SearchHit {
    pub object_type: String,
    pub id: Uuid,
    pub title: String,
    pub snippet: String,
    pub space_id: Uuid,
    pub space_name: String,
    pub score: f64,
    pub section: Option<String>,
    pub heading_anchor: Option<String>,
    pub file_page: Option<i32>,
    pub parent_path: Vec<String>,
    pub actor_type: String,
    pub actor_name: String,
    pub updated_at: DateTime<Utc>,
}

#[derive(Clone, Debug, Serialize)]
pub struct Citation {
    pub object_type: String,
    pub id: Uuid,
    pub title: String,
    pub parent_path: Vec<String>,
    pub section: Option<String>,
    pub heading_anchor: Option<String>,
    pub file_page: Option<i32>,
}

#[derive(Clone, Debug, Serialize)]
pub struct AnswerSpan {
    pub text: String,
    pub citation: Citation,
}

#[derive(Clone, Debug, Serialize)]
pub struct Answer {
    pub spans: Vec<AnswerSpan>,
}

#[derive(Clone, Debug, Deserialize)]
pub struct SearchRequest {
    pub prompt: String,
    pub space_id: Option<Uuid>,
    pub types: Option<Vec<String>>,
    pub limit: Option<i64>,
    pub offset: Option<i64>,
}

#[derive(Clone, Debug, sqlx::FromRow)]
pub struct SearchDoc {
    pub object_id: Uuid,
    pub object_type: String,
    pub space_id: Uuid,
    pub source_id: Uuid,
    pub title: String,
    pub body: String,
    pub parent_path: Vec<String>,
    pub actor_type: String,
    pub actor_name: String,
    pub updated_at: DateTime<Utc>,
}

#[derive(Clone, Debug, sqlx::FromRow)]
pub struct PageRow {
    pub id: Uuid,
    pub workspace_id: Uuid,
    pub space_id: Uuid,
    pub parent_kind: String,
    pub parent_id: Uuid,
    pub title: String,
    pub body: String,
    pub deleted_at: Option<DateTime<Utc>>,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
    pub created_by_type: String,
    pub created_by_id: Uuid,
    pub updated_by_type: String,
    pub updated_by_id: Uuid,
}

#[derive(Clone, Debug, sqlx::FromRow)]
pub struct DatabaseRow {
    pub id: Uuid,
    pub workspace_id: Uuid,
    pub space_id: Uuid,
    pub parent_kind: String,
    pub parent_id: Uuid,
    pub title: String,
    pub properties: Value,
    pub deleted_at: Option<DateTime<Utc>>,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
    pub created_by_type: String,
    pub created_by_id: Uuid,
    pub updated_by_type: String,
    pub updated_by_id: Uuid,
}

#[derive(Clone, Debug, sqlx::FromRow)]
pub struct RecordRow {
    pub id: Uuid,
    pub workspace_id: Uuid,
    pub space_id: Uuid,
    pub database_id: Uuid,
    pub title: String,
    pub properties: Value,
    pub deleted_at: Option<DateTime<Utc>>,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
    pub created_by_type: String,
    pub created_by_id: Uuid,
    pub updated_by_type: String,
    pub updated_by_id: Uuid,
}

#[derive(Clone, Debug, sqlx::FromRow)]
pub struct FileRow {
    pub id: Uuid,
    pub workspace_id: Uuid,
    pub space_id: Uuid,
    pub filename: String,
    pub media_type: String,
    pub size_bytes: i64,
    pub storage_key: String,
    pub extracted_text: Option<String>,
    pub extraction_ok: Option<bool>,
    pub attach_kind: Option<String>,
    pub attach_id: Option<Uuid>,
    pub deleted_at: Option<DateTime<Utc>>,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
    pub created_by_type: String,
    pub created_by_id: Uuid,
    pub updated_by_type: String,
    pub updated_by_id: Uuid,
}
