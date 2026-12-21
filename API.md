# Neocean v1 HTTP API

The Rust backend owns this contract. The Next.js frontend and MCP clients call it.
The frontend never talks to Postgres.

Base path: `/v1`. JSON unless noted. Timestamps are RFC 3339 UTC.

MCP (`POST /mcp`) exposes the same operations as tools. HTTP is the contract the UI uses.

## Auth

Every call except `POST /v1/auth/login` and `GET /health` requires a human session or an agent key.

| Caller | Credential |
| --- | --- |
| Human | Cookie `neocean_session` (HttpOnly) or `Authorization: Bearer <session>` |
| Agent | `Authorization: Bearer <agent_key>` |

A missing or invalid credential returns `401` `{ "error": "unauthenticated" }`.
A valid caller that lacks a grant or space returns `403` `{ "error": "forbidden" }` with no titles or snippets.
A missing or deleted object, or an object outside the caller's spaces, returns `404` `{ "error": "This object is not available." }`.

Failed sign-in is always `401` `{ "error": "User id or password is incorrect." }`.

### POST /v1/auth/login

```json
{ "userid": "admin", "password": "..." }
```

Sets `neocean_session`. Response:

```json
{ "userid": "admin", "is_admin": true }
```

### POST /v1/auth/logout

Ends the session. `204`.

### GET /v1/auth/me

```json
{ "userid": "admin", "is_admin": true, "actor_type": "human" }
```

## Search

### POST /v1/search

Human session or agent key with `read`.

```json
{
  "prompt": "what did we decide about ranking",
  "space_id": null,
  "types": ["page", "record", "file"],
  "limit": 20,
  "offset": 0
}
```

`space_id`, `types`, `limit`, and `offset` are optional. Agent search is limited to the key's spaces even when `space_id` is omitted.

```json
{
  "rewritten_query": "ranking decision RRF",
  "rewrite_failed": false,
  "hits": [
    {
      "object_type": "page",
      "id": "uuid",
      "title": "Ranking",
      "snippet": "...",
      "space_id": "uuid",
      "space_name": "Engineering",
      "score": 0.82,
      "section": "RRF",
      "heading_anchor": "rrf",
      "file_page": null,
      "parent_path": ["Specs"],
      "actor_type": "agent",
      "actor_name": "writer",
      "updated_at": "2026-12-20T00:00:00Z"
    }
  ],
  "answer": {
    "spans": [
      {
        "text": "Use RRF, not raw-score normalization.",
        "citation": {
          "object_type": "page",
          "id": "uuid",
          "title": "Ranking",
          "parent_path": ["Specs"],
          "section": "RRF",
          "heading_anchor": "rrf",
          "file_page": null
        }
      }
    ]
  }
}
```

`answer` is omitted when the prompt is not a question, when nothing retrieved supports an answer, or when answer assembly fails. Each span is quoted from an already-authorized hit. An unsourced span is dropped.

When rewrite fails, `rewrite_failed` is `true` and `rewritten_query` is the original prompt.

## Spaces and browse

Humans see every space. Agents see granted spaces only.

### GET /v1/spaces

```json
{ "spaces": [{ "id": "uuid", "name": "Engineering", "page_count": 2, "database_count": 1, "file_count": 0 }] }
```

### GET /v1/spaces/:id/tree

Mixed tree of pages and databases. Files are listed separately.

```json
{
  "space": { "id": "uuid", "name": "Engineering" },
  "tree": [
    {
      "object_type": "page",
      "id": "uuid",
      "title": "Specs",
      "children": [
        { "object_type": "database", "id": "uuid", "title": "Tasks", "children": [] }
      ]
    }
  ],
  "files": [{ "id": "uuid", "filename": "notes.pdf", "media_type": "application/pdf" }]
}
```

A page nested under a record appears under that record in the tree. Records themselves are not tree nodes; they open from the table.

## Pages

Parent is `{ "kind": "space" | "page" | "record", "id": "uuid" }`. Same space only. No cycles.

### POST /v1/pages

Write grant.

```json
{ "space_id": "uuid", "parent": { "kind": "space", "id": "uuid" }, "title": "Specs", "body": "# Ranking\n..." }
```

### GET /v1/pages/:id

```json
{
  "id": "uuid",
  "space_id": "uuid",
  "space_name": "Engineering",
  "title": "Specs",
  "body": "# Ranking\n...",
  "parent": { "kind": "space", "id": "uuid" },
  "parent_path": [],
  "headings": [{ "text": "Ranking", "anchor": "ranking", "level": 1 }],
  "children": [{ "object_type": "page", "id": "uuid", "title": "RRF" }],
  "provenance": {
    "actor_type": "human",
    "actor_id": "uuid",
    "actor_name": "admin",
    "created_at": "...",
    "updated_at": "..."
  }
}
```

### PATCH /v1/pages/:id

Write grant. Any of `title`, `body`, `parent`.

### DELETE /v1/pages/:id

Delete grant. Soft-deletes the page and descendants. `204`.

## Databases and records

Property types: `title`, `text`, `number`, `select`, `multi_select`, `date`, `checkbox`, `url`, `relation`.
A relation names `target_database_id` in the same space.

### GET /v1/databases?space_id=

Lists databases in allowed spaces, including nested ones.

### POST /v1/databases

```json
{
  "space_id": "uuid",
  "parent": { "kind": "page", "id": "uuid" },
  "title": "Tasks",
  "properties": [
    { "id": "title", "name": "Title", "type": "title" },
    { "id": "status", "name": "Status", "type": "select", "options": ["open", "done"] }
  ]
}
```

### GET /v1/databases/:id

Schema, parent path, child pages and tables, provenance. `include_records=true` adds records.

### PATCH /v1/databases/:id

`title`, `properties`, `parent`.

### DELETE /v1/databases/:id

Soft-deletes the table, its records, and their descendants. `204`.

### POST /v1/databases/:id/records

```json
{ "properties": { "title": "Ship search", "status": "open" } }
```

### POST /v1/databases/:id/query

```json
{ "filter": { "status": "open" }, "prompt": null, "limit": 50 }
```

### GET /v1/records/:id

Properties, attachments, child pages and tables, parent path, provenance.

### PATCH /v1/records/:id

```json
{ "properties": { "status": "done" } }
```

### DELETE /v1/records/:id

Soft-deletes the record and descendants. `204`.

## Files

Original blobs stay stored after delete. Extracted text is indexed when extraction works.

### POST /v1/files

Write grant. `multipart/form-data`: `file`, `space_id`, optional `attach_kind` (`page`|`record`), optional `attach_id`.

### GET /v1/files/:id

Metadata, extracted text, extraction status, provenance. No blob.

### GET /v1/files/:id/content

Original bytes. `Content-Disposition: attachment`.

### PATCH /v1/files/:id

```json
{ "filename": "notes.pdf" }
```

### DELETE /v1/files/:id

Hides the file from default search and browse. The blob stays. `204`.

## Audit

### GET /v1/audit?space_id=&actor_type=&object_type=&limit=&offset=

Human session.

```json
{
  "events": [
    {
      "id": "uuid",
      "created_at": "...",
      "actor_type": "agent",
      "actor_name": "writer",
      "action": "updated",
      "object_type": "page",
      "object_id": "uuid",
      "object_title": "Specs",
      "space_id": "uuid",
      "space_name": "Engineering"
    }
  ]
}
```

## Admin

Human admin session only.

### POST /v1/admin/spaces

```json
{ "name": "Engineering" }
```

### PATCH /v1/admin/spaces/:id

```json
{ "name": "Eng" }
```

### GET /v1/admin/members

```json
{ "members": [{ "id": "uuid", "userid": "admin", "is_admin": true, "created_at": "..." }] }
```

### POST /v1/admin/members

```json
{ "userid": "ada", "password": "..." }
```

The password is hashed with argon2id. It is never returned.

### POST /v1/admin/members/:id/password

```json
{ "password": "..." }
```

### GET /v1/admin/keys

Prefix only. Never the full secret after creation.

### POST /v1/admin/keys

```json
{ "name": "writer", "space_ids": ["uuid"], "can_read": true, "can_write": true, "can_delete": false }
```

Response includes `secret` once.

### PATCH /v1/admin/keys/:id

`name`, `space_ids`, `can_read`, `can_write`, `can_delete`.

### POST /v1/admin/keys/:id/revoke

Revoked keys stop working immediately.

### GET /v1/admin/rewrite

```json
{ "provider": "deepinfra", "model": "Qwen/Qwen3.5-9B" }
```

### PUT /v1/admin/rewrite

```json
{ "provider": "groq" }
```

`provider` is `deepinfra` (`Qwen/Qwen3.5-9B`) or `groq` (`openai/gpt-oss-20b`).

## MCP

`POST /mcp` is JSON-RPC. Agent key required.

Tools match PRD section 7. Read tools need `read`. Write tools need `write`. Delete tools need `delete`. Space grants still apply.

## Errors

| Status | Body |
| --- | --- |
| 400 | `{ "error": "..." }` validation |
| 401 | unauthenticated or failed sign-in |
| 403 | `{ "error": "forbidden" }` |
| 404 | `{ "error": "This object is not available." }` |
| 409 | cycle, cross-space move, or duplicate userid/space name |

## Health

`GET /health` → `{ "ok": true }`
