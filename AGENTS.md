# AGENTS.md

Working rules for agents on Neocean. Read this before touching code.

Product requirements live in [PRD.md](PRD.md). Human UI design lives in [DESIGN.md](DESIGN.md).
When this file, DESIGN.md, and the PRD disagree, the PRD wins - and flag the conflict
instead of silently picking one.

## 1. Two tools, two different jobs

Do not conflate these. They operate on different things.

### Ponytail - governs what you build

Skill: `~/.cursor/plugins/cache/ponytail/*/skills/ponytail/SKILL.md`. Default intensity
`full`. Active on every coding task unless the user says "stop ponytail" or "normal mode".

Climb the ladder and stop at the first rung that holds:

1. Does this need to exist at all? Speculative need means skip it and say so in one line.
2. Already in this codebase? Reuse the existing helper, type, or pattern.
3. Does the standard library do it?
4. Does a native platform feature cover it?
5. Does an already-installed dependency solve it? Never add a dependency for a few lines.
6. Can it be one line?
7. Only then: the minimum code that works.

Rules that follow from the ladder:

- No unrequested abstractions. No interface with one implementation, no factory for one product, no config for a value that never changes.
- No boilerplate or scaffolding "for later."
- Deletion beats addition. Boring beats clever.
- Fewest files. Shortest diff that actually solves the problem.
- Mark deliberate simplifications that cut a real corner with a `ponytail:` comment naming the ceiling and the upgrade path.

**Bug fix means root cause, not symptom.** A report names a symptom. Grep every caller of
the function you are about to change before you change it. One guard in the shared function
is a smaller diff than a guard in every caller. Patching only the path the ticket names
leaves the sibling callers broken.

**Never simplify away:** input validation at trust boundaries, error handling that prevents
data loss, security measures, accessibility basics, or anything the user explicitly asked for.

**Lazy code without its check is unfinished.** Non-trivial logic (a branch, a loop, a parser,
a money or security path) leaves one runnable check behind - the smallest thing that fails
if the logic breaks. No frameworks, no fixtures, no per-function suites unless asked.

### Headroom - governs what reaches the model

Skill: [.cursor/skills/headroom/SKILL.md](.cursor/skills/headroom/SKILL.md). CLI installed as
`headroom` 0.46.0.

Headroom compresses what the agent reads - tool outputs, logs, JSON, search results, long
chat history - before it reaches the model. It is not a code style tool and it does not
decide what gets built.

- In-app use: `from headroom import compress` wraps OpenAI or Anthropic message dicts. Compression applies to `tool` and assistant messages; user messages are left alone unless you pass `compress_user_messages=True`. Keep retrieved documents, logs, and search results in tool messages.
- Set `HEADROOM_OFFLINE=1` in CI and sandboxes. It blocks the update check, the model and pricing downloads, and the beacon.
- Base package only for the in-app path. Do not install `[all]` or `[ml]` unless the eval harness needs them.
- Never let compression drop error lines or stack traces. Those are the whole point of reading a log.
- Do not claim a savings percentage. Print `tokens_before` and `tokens_after`.

Coding-agent wrapping (`headroom wrap cursor`) is a manual, per-machine step: it starts a
long-running proxy and requires setting Base URL under Cursor's Settings > Models. It is not
part of the repo and no agent should assume it is active.

## 2. Memory: Supermemory is the default

`containerTag` on every call: `repo_neocean__fb0bc147342c3e3c`. Calls without it land in a
different space and will not be found again.

**Before every turn**, decide whether prior work, decisions, preferences, bugs, or conventions
could help. If so, call `search_memory` before doing the work. Skip recall for greetings,
acknowledgements, and unrelated one-line requests.

**Save with `add_memory` when:**

- An architecture, schema, or data-model decision is made.
- A hard bug is solved - save the root cause, not just the fix.
- A repository convention or pattern is discovered.
- The user says "remember this", "save this", or "don't forget."

**Use `forget` mode when a decision is superseded.** Do not leave contradictory decisions
in the container; a future agent will find both and pick wrong.

## 3. Neocean stack constraints

These are the rules most likely to be violated by an agent that has not read the PRD.

**Rust backend owns the logic.** The HTTP API, MCP server, auth checks, query rewrite, hybrid
search, ranking, writes, and file extraction all live in Rust. Do not put business logic in
Next.js.

**The frontend never touches Postgres.** The Next.js app talks to the Rust backend only.
No direct database access from the frontend, ever.

**Postgres is the source of truth and the search engine.** Pages, records, extracted file
text, metadata, and embeddings live in Postgres. There is no separate search cluster in v1.

**Redis is optional and never authoritative.** When present it caches rewritten queries and
hot ranked results. Search must work correctly with Redis absent or down. Cache entries are
keyed by workspace, actor scope, query, and filters so one agent key cannot read another
key's cached hits.

**Authorization applies inside the ranking query.** Workspace, allowed-space, and deleted
filters belong in the same query path that ranks results. Never retrieve broadly and
post-filter - that leaks object titles and snippets from disallowed spaces.

**Human login is userid and password.** The Rust backend verifies the password against an
argon2id hash. Never store, log, or return the plaintext password. The frontend posts the
credentials and holds only the session. No magic link, Google login, or public signup in v1.

**Scoping rules.** Agent search is limited to the key's allowed spaces. Human search covers
the whole workspace. Deleted objects do not appear in default results.

**MCP grants are per key.** Each agent key independently grants `read`, `write`, and
`delete`. Read covers search and fetch. Write covers create, update, and upload. Delete
covers `delete_page`, `delete_database`, `delete_record`, and `delete_file`. A missing grant
fails the call and does not leak titles or snippets. Space grants still apply.

**Pages and tables nest in one tree.** A page or database parent is the space root, a page,
or a record. Same space only. No cycles. Search returns the nested object with its parent
path. Deleting a parent removes descendants from default results. See PRD section 5.

**Every write records provenance:** actor type (human or agent), actor id, timestamp, space.
Humans use it to audit; agents read it to decide whether to trust a result.

**Tenancy fields from day one.** Persist `workspace_id` / `tenant_id` on core rows, keys, and
files even though v1 is single-workspace. Do not build org signup, billing, or cross-tenant
admin.

**Deploy is GitHub to Railway.** Railway hosts the Next.js frontend, the Rust backend, and
Postgres with `pgvector`. Optional Redis is a Railway service. v1 skips a local backend and
goes straight to that production deploy. Secrets live in Railway environment variables.

**Rewrite models are locked behind one Rust contract.** The contract returns rewritten text,
optional filters, and ranking hints - nothing else. DeepInfra `Qwen/Qwen3.5-9B` is the default;
Groq `openai/gpt-oss-20b` is the alternate. DeepInfra keeps thinking off. Groq uses
`reasoning_effort: "low"` and reads only `message.content`. If the active provider fails, fall
back to the raw prompt against Postgres. Changing the rewrite model must not change Postgres,
MCP, the UI, or the content schema.

**Ranking conventions.** Ranking runs in one Rust function over Postgres. These invariants
are load-bearing and must not be re-decided per caller. See PRD section 6.

- Use **RRF (rank fusion)**, not raw-score normalization. BM25/`ts_rank` scores and pgvector
  cosine distances are not comparable; fuse ranks.
- **Normalize per active stream.** A stream that returns nothing (embeddings off, index cold)
  must not penalize a result. Normalize by the weights of the streams that actually returned
  rows.
- **Authorization filters are part of the ranking query.** Build each fused stream from
  already-scoped rows. Never fuse broadly then filter - that leaks titles and snippets from
  disallowed spaces.
- **Result diversity is capped** per source container, with a backfill pass so the cap never
  shrinks the result count.
- **Reranker failures fall back silently** to the fused order. Never return a partially scored
  window as final; partial scores are not comparable to fused scores.
- The rewrite contract stays narrow: one rewritten query, plus optional filters and ranking
  hints. Multi-query expansion is deferred and must not be added to the contract without
  revisiting PRD section 12.
- **Answers are extractive and cited.** When search answers a question, every span is quoted
  from an already-authorized hit and cites the original object, plus the markdown heading or
  file page when that locator exists. An unsourced span is dropped. Answer assembly runs after
  ranking and must not widen the rewrite contract. See PRD section 6.

**Original files stay intact.** Object storage holds the original blob; extracted text is
written back to Postgres for indexing. No file-size caps. If extraction fails, the file stays
stored and searchable by filename and metadata.

**Agent writes commit immediately.** There is no draft-and-approve queue and no approval
workflow in v1.

## 4. Non-goals

Do not propose, scaffold, or partially build these. They are out of scope for v1:

- A Notion-class block editor, slash commands, or a visual page canvas (page body is markdown)
- Multi-tenant SaaS billing, org signup, or customer isolation beyond the reserved tenant field
- Public sharing, guest access, or a published docs site
- Real-time collaborative editing
- Workflows, automations, or agent orchestration inside Neocean
- Import connectors for Notion, Drive, or email
- Per-page ACLs beyond space membership
- Mobile apps
- On-prem or self-hosted packaging

The human UI stays thin: search, browse, object view, correct, audit, admin. It should not
grow into an editor.

## 5. Repository layout

```text
Neocean/
  AGENTS.md
  DESIGN.md
  PRD.md
  .cursor/
    skills/headroom/SKILL.md   # Headroom skill, versioned with the repo
  backend/                     # Rust: HTTP API + MCP server + retrieval
    src/
      api/                     # HTTP handlers (same operations as MCP)
      mcp/                     # MCP tools: search, get_page, create_page, ...
      rewrite/                 # one rewrite interface, DeepInfra + Groq impls
      search/                  # hybrid keyword + vector retrieval and ranking
      auth/                    # agent keys, space scoping
      files/                   # object storage + text extraction jobs
    migrations/                # sqlx migrations
  frontend/                    # Next.js: thin search-first UI
    app/                       # search home, browse, object view, correct, audit, admin
  docker-compose.yml           # unused in v1; Railway hosts Postgres
```

Names are proposals for the first commit. Confirm before creating directories.

## 6. Commands

None of these work yet - no code exists. They are the intended entry points as each service
lands.

```bash
# Backend checks (no local Postgres required)
cargo clippy -- -D warnings
cargo test

# Frontend checks
pnpm lint
pnpm build

# Production: push the deploy branch; Railway builds frontend, backend, and runs migrations
# against Railway Postgres. DATABASE_URL and other secrets live in Railway.
```

## 7. Local environment

Verified on this machine on 2026-12-20.

| Tool | Status | Notes |
| --- | --- | --- |
| `headroom` 0.46.0 | Installed | `uv tool install --python 3.13 "headroom-ai[all]"` |
| `uv` 0.14.0 | Installed | `~/.local/bin/uv` |
| Python 3.13.18 | Installed | Via `uv python install 3.13` |
| `rustc` / `cargo` 1.95.0 | Installed | `~/.cargo/bin` |
| Node v24.15.0 | Installed | |
| `pnpm` 12.30.1 | Installed | Activated via `corepack` |
| Local Postgres 17 + `pgvector` | Skipped | v1 goes straight to Railway production |
| Docker | Not required | No local container runtime needed for v1 |

**v1 skips the local backend.** The workspace is single-user for now. Code against Railway:
push to GitHub, Railway runs the frontend, the Rust backend, and Postgres with `pgvector`.
Do not block backend work on local Postgres or Docker. Do not fake a local Postgres.
