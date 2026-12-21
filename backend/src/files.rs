use std::path::{Path, PathBuf};

use crate::error::{AppError, AppResult};

pub fn storage_dir() -> PathBuf {
    std::env::var("FILE_DIR")
        .map(PathBuf::from)
        .unwrap_or_else(|_| PathBuf::from("/data/files"))
}

pub async fn store_blob(key: &str, bytes: &[u8]) -> AppResult<()> {
    let dir = storage_dir();
    tokio::fs::create_dir_all(&dir)
        .await
        .map_err(|e| AppError::Internal(e.into()))?;
    tokio::fs::write(dir.join(key), bytes)
        .await
        .map_err(|e| AppError::Internal(e.into()))?;
    Ok(())
}

pub async fn read_blob(key: &str) -> AppResult<Vec<u8>> {
    tokio::fs::read(storage_dir().join(key))
        .await
        .map_err(|_| AppError::NotFound)
}

pub fn extract_text(filename: &str, media_type: &str, bytes: &[u8]) -> (Option<String>, bool) {
    let lower = filename.to_ascii_lowercase();
    if media_type.starts_with("text/")
        || lower.ends_with(".md")
        || lower.ends_with(".txt")
        || lower.ends_with(".csv")
        || lower.ends_with(".json")
    {
        return match String::from_utf8(bytes.to_vec()) {
            Ok(text) => (Some(text), true),
            Err(_) => (None, false),
        };
    }
    if media_type == "application/pdf" || lower.ends_with(".pdf") {
        return match pdf_extract::extract_text_from_mem(bytes) {
            Ok(text) if !text.trim().is_empty() => (Some(text), true),
            _ => (None, false),
        };
    }
    (None, false)
}

pub fn guess_media_type(filename: &str, fallback: &str) -> String {
    mime_guess::from_path(Path::new(filename))
        .first_raw()
        .unwrap_or(fallback)
        .to_string()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn plain_text_extracts_and_unknown_types_stay_searchable_by_filename() {
        let (text, ok) = extract_text("notes.txt", "text/plain", b"ranking uses RRF");
        assert!(ok);
        assert_eq!(text.as_deref(), Some("ranking uses RRF"));
        let (text, ok) = extract_text("photo.png", "image/png", b"\x89PNG");
        assert!(!ok);
        assert!(text.is_none());
    }
}
