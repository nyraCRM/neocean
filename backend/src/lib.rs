pub mod api;
pub mod auth;
pub mod error;
pub mod files;
pub mod markdown;
pub mod mcp;
pub mod models;
pub mod rank;
pub mod rewrite;
pub mod search;
pub mod store;

use sqlx::PgPool;

#[derive(Clone)]
pub struct AppState {
    pub pool: PgPool,
    pub dummy_hash: String,
}
