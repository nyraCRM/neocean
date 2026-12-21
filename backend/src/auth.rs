use argon2::Argon2;
use argon2::password_hash::phc::PasswordHash;
use argon2::password_hash::{PasswordHasher, PasswordVerifier};
use rand::Rng;
use sha2::{Digest, Sha256};
use uuid::Uuid;

use crate::error::{AppError, AppResult};

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum ActorType {
    Human,
    Agent,
}

impl ActorType {
    pub fn as_str(self) -> &'static str {
        match self {
            ActorType::Human => "human",
            ActorType::Agent => "agent",
        }
    }
}

#[derive(Clone, Debug)]
pub struct Actor {
    pub workspace_id: Uuid,
    pub tenant_id: Uuid,
    pub actor_type: ActorType,
    pub actor_id: Uuid,
    pub actor_name: String,
    pub is_admin: bool,
    pub space_ids: Option<Vec<Uuid>>,
    pub can_read: bool,
    pub can_write: bool,
    pub can_delete: bool,
}

impl Actor {
    pub fn require_read(&self) -> AppResult<()> {
        if self.can_read {
            Ok(())
        } else {
            Err(AppError::Forbidden)
        }
    }

    pub fn require_write(&self) -> AppResult<()> {
        if self.can_write {
            Ok(())
        } else {
            Err(AppError::Forbidden)
        }
    }

    pub fn require_delete(&self) -> AppResult<()> {
        if self.can_delete {
            Ok(())
        } else {
            Err(AppError::Forbidden)
        }
    }

    pub fn require_admin(&self) -> AppResult<()> {
        if self.actor_type == ActorType::Human && self.is_admin {
            Ok(())
        } else {
            Err(AppError::Forbidden)
        }
    }

    pub fn can_see_space(&self, space_id: Uuid) -> bool {
        match &self.space_ids {
            None => true,
            Some(ids) => ids.contains(&space_id),
        }
    }

    pub fn allowed_spaces(&self, requested: Option<Uuid>) -> AppResult<Option<Vec<Uuid>>> {
        if let Some(space_id) = requested {
            if self.can_see_space(space_id) {
                Ok(Some(vec![space_id]))
            } else {
                Err(AppError::NotFound)
            }
        } else {
            Ok(self.space_ids.clone())
        }
    }
}

pub fn hash_password(password: &str) -> AppResult<String> {
    Argon2::default()
        .hash_password(password.as_bytes())
        .map(|h| h.to_string())
        .map_err(|e| AppError::Internal(anyhow::anyhow!("password hash failed: {e}")))
}

pub fn verify_password(password: &str, hash: &str) -> bool {
    let Ok(parsed) = PasswordHash::new(hash) else {
        return false;
    };
    Argon2::default()
        .verify_password(password.as_bytes(), &parsed)
        .is_ok()
}

pub fn hash_token(token: &str) -> String {
    hex::encode(Sha256::digest(token.as_bytes()))
}

pub fn random_token() -> String {
    let mut bytes = [0u8; 32];
    rand::rng().fill_bytes(&mut bytes);
    hex::encode(bytes)
}

pub fn new_agent_secret() -> (String, String, String) {
    let secret = format!("nk_{}", random_token());
    let prefix = secret.chars().take(11).collect::<String>();
    let hash = hash_token(&secret);
    (secret, prefix, hash)
}

pub fn dummy_password_hash() -> String {
    hash_password("neocean-dummy-password").unwrap_or_else(|_| "invalid".into())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn password_round_trip_and_reject() {
        let hash = hash_password("correct horse").unwrap();
        assert!(verify_password("correct horse", &hash));
        assert!(!verify_password("wrong", &hash));
        assert!(!hash.contains("correct horse"));
    }

    #[test]
    fn agent_without_read_cannot_search() {
        let actor = Actor {
            workspace_id: Uuid::nil(),
            tenant_id: Uuid::nil(),
            actor_type: ActorType::Agent,
            actor_id: Uuid::nil(),
            actor_name: "writer".into(),
            is_admin: false,
            space_ids: Some(vec![]),
            can_read: false,
            can_write: true,
            can_delete: false,
        };
        assert!(actor.require_read().is_err());
        assert!(actor.require_write().is_ok());
        assert!(actor.require_delete().is_err());
    }
}
