CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE workspaces (
  id UUID PRIMARY KEY,
  tenant_id UUID NOT NULL,
  name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE users (
  id UUID PRIMARY KEY,
  workspace_id UUID NOT NULL REFERENCES workspaces(id),
  tenant_id UUID NOT NULL,
  userid TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  is_admin BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (workspace_id, userid)
);

CREATE TABLE sessions (
  id UUID PRIMARY KEY,
  workspace_id UUID NOT NULL,
  tenant_id UUID NOT NULL,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE spaces (
  id UUID PRIMARY KEY,
  workspace_id UUID NOT NULL REFERENCES workspaces(id),
  tenant_id UUID NOT NULL,
  name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (workspace_id, name)
);

CREATE TABLE agent_keys (
  id UUID PRIMARY KEY,
  workspace_id UUID NOT NULL,
  tenant_id UUID NOT NULL,
  name TEXT NOT NULL,
  prefix TEXT NOT NULL,
  secret_hash TEXT NOT NULL,
  can_read BOOLEAN NOT NULL DEFAULT false,
  can_write BOOLEAN NOT NULL DEFAULT false,
  can_delete BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  revoked_at TIMESTAMPTZ
);

CREATE TABLE agent_key_spaces (
  key_id UUID NOT NULL REFERENCES agent_keys(id) ON DELETE CASCADE,
  space_id UUID NOT NULL REFERENCES spaces(id) ON DELETE CASCADE,
  PRIMARY KEY (key_id, space_id)
);

CREATE TABLE pages (
  id UUID PRIMARY KEY,
  workspace_id UUID NOT NULL,
  tenant_id UUID NOT NULL,
  space_id UUID NOT NULL REFERENCES spaces(id),
  parent_kind TEXT NOT NULL CHECK (parent_kind IN ('space', 'page', 'record')),
  parent_id UUID NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL DEFAULT '',
  deleted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by_type TEXT NOT NULL CHECK (created_by_type IN ('human', 'agent')),
  created_by_id UUID NOT NULL,
  updated_by_type TEXT NOT NULL CHECK (updated_by_type IN ('human', 'agent')),
  updated_by_id UUID NOT NULL
);

CREATE TABLE databases (
  id UUID PRIMARY KEY,
  workspace_id UUID NOT NULL,
  tenant_id UUID NOT NULL,
  space_id UUID NOT NULL REFERENCES spaces(id),
  parent_kind TEXT NOT NULL CHECK (parent_kind IN ('space', 'page', 'record')),
  parent_id UUID NOT NULL,
  title TEXT NOT NULL,
  properties JSONB NOT NULL DEFAULT '[]'::jsonb,
  deleted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by_type TEXT NOT NULL CHECK (created_by_type IN ('human', 'agent')),
  created_by_id UUID NOT NULL,
  updated_by_type TEXT NOT NULL CHECK (updated_by_type IN ('human', 'agent')),
  updated_by_id UUID NOT NULL
);

CREATE TABLE records (
  id UUID PRIMARY KEY,
  workspace_id UUID NOT NULL,
  tenant_id UUID NOT NULL,
  space_id UUID NOT NULL REFERENCES spaces(id),
  database_id UUID NOT NULL REFERENCES databases(id),
  title TEXT NOT NULL DEFAULT '',
  properties JSONB NOT NULL DEFAULT '{}'::jsonb,
  deleted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by_type TEXT NOT NULL CHECK (created_by_type IN ('human', 'agent')),
  created_by_id UUID NOT NULL,
  updated_by_type TEXT NOT NULL CHECK (updated_by_type IN ('human', 'agent')),
  updated_by_id UUID NOT NULL
);

CREATE TABLE files (
  id UUID PRIMARY KEY,
  workspace_id UUID NOT NULL,
  tenant_id UUID NOT NULL,
  space_id UUID NOT NULL REFERENCES spaces(id),
  filename TEXT NOT NULL,
  media_type TEXT NOT NULL,
  size_bytes BIGINT NOT NULL,
  storage_key TEXT NOT NULL,
  extracted_text TEXT,
  extraction_ok BOOLEAN,
  attach_kind TEXT CHECK (attach_kind IS NULL OR attach_kind IN ('page', 'record')),
  attach_id UUID,
  deleted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by_type TEXT NOT NULL CHECK (created_by_type IN ('human', 'agent')),
  created_by_id UUID NOT NULL,
  updated_by_type TEXT NOT NULL CHECK (updated_by_type IN ('human', 'agent')),
  updated_by_id UUID NOT NULL
);

CREATE TABLE activity (
  id UUID PRIMARY KEY,
  workspace_id UUID NOT NULL,
  tenant_id UUID NOT NULL,
  space_id UUID,
  actor_type TEXT NOT NULL CHECK (actor_type IN ('human', 'agent')),
  actor_id UUID NOT NULL,
  actor_name TEXT NOT NULL,
  action TEXT NOT NULL CHECK (action IN ('created', 'updated', 'deleted')),
  object_type TEXT NOT NULL,
  object_id UUID NOT NULL,
  object_title TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE settings (
  workspace_id UUID PRIMARY KEY REFERENCES workspaces(id),
  tenant_id UUID NOT NULL,
  rewrite_provider TEXT NOT NULL DEFAULT 'deepinfra'
    CHECK (rewrite_provider IN ('deepinfra', 'groq')),
  w_lex REAL NOT NULL DEFAULT 0.4,
  w_vec REAL NOT NULL DEFAULT 0.6,
  rrf_k INTEGER NOT NULL DEFAULT 60,
  max_per_source INTEGER NOT NULL DEFAULT 3,
  rerank_enabled BOOLEAN NOT NULL DEFAULT false
);

CREATE TABLE search_docs (
  object_id UUID PRIMARY KEY,
  object_type TEXT NOT NULL CHECK (object_type IN ('page', 'record', 'file')),
  workspace_id UUID NOT NULL,
  tenant_id UUID NOT NULL,
  space_id UUID NOT NULL,
  source_id UUID NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL DEFAULT '',
  parent_path TEXT[] NOT NULL DEFAULT '{}',
  actor_type TEXT NOT NULL,
  actor_name TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL,
  deleted BOOLEAN NOT NULL DEFAULT false,
  tsv tsvector GENERATED ALWAYS AS (
    setweight(to_tsvector('english', coalesce(title, '')), 'A') ||
    setweight(to_tsvector('english', coalesce(body, '')), 'B')
  ) STORED,
  embedding vector(1536)
);

CREATE INDEX pages_space_live ON pages (space_id) WHERE deleted_at IS NULL;
CREATE INDEX pages_parent ON pages (parent_kind, parent_id);
CREATE INDEX databases_space_live ON databases (space_id) WHERE deleted_at IS NULL;
CREATE INDEX databases_parent ON databases (parent_kind, parent_id);
CREATE INDEX records_database_live ON records (database_id) WHERE deleted_at IS NULL;
CREATE INDEX files_space_live ON files (space_id) WHERE deleted_at IS NULL;
CREATE INDEX activity_workspace_time ON activity (workspace_id, created_at DESC);
CREATE INDEX search_docs_scope ON search_docs (workspace_id, space_id) WHERE deleted = false;
CREATE INDEX search_docs_tsv ON search_docs USING GIN (tsv);
CREATE INDEX search_docs_embedding ON search_docs USING hnsw (embedding vector_cosine_ops);
CREATE INDEX sessions_expires ON sessions (expires_at);
