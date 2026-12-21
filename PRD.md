# Neocean v1 Product Requirements Document

**Product:** Neocean  
**Status:** Draft for v1  
**Date:** 2026-12-20  
**Source brief:** Search-First Notion Alternative Brief (Neocean / PSRI), Supermemory space `Neocean`

## 1. Problem

Notion is built around humans authoring pages in a rich block editor. That model weakens when most content is already written by AI agents. The expensive surface becomes a heavy editor, while the real bottleneck is finding the right page, record, or file from an imprecise natural-language request.

Teams still need the objects Notion made familiar: pages, databases, files, and search. They do not need a Notion-class authoring canvas as the center of the product.

Neocean is a search-first knowledge system. Agents create and update content through MCP and API. Humans search, browse, correct, and audit. Ranked retrieval is the default path for both.

## 2. Users and jobs to be done

### Primary user: AI agents

Agents are the main authors and the main readers.

Jobs:

- Find the most relevant pages, records, and files for a task without writing a precise query.
- Read a retrieved object in a form that is complete enough to act on.
- Create and update pages, database records, and files directly through MCP.
- Stay inside the spaces their API key is allowed to touch.

### Secondary user: humans

Humans share one workspace. They are not the main authors.

Jobs:

- Search and browse what agents wrote.
- Audit provenance: who or which agent wrote this, and when.
- Correct or override agent-written content when it is wrong.
- Manage spaces, membership, and scoped agent keys.
- Write content themselves when needed.

## 3. Product principles

1. **Search-first, not editor-first.** The main path is fast search in the UI or an MCP `search` call. The human UI exists to browse, correct, and audit.
2. **Ranking over authoring chrome.** Query rewriting and hybrid retrieval matter more than a sophisticated editor. Users and agents will not write precise queries.
3. **Dual content model.** Free-text pages and structured database records both exist, and both influence ranking.
4. **Original files stay intact.** PDFs, images, and other uploads are stored as-is. Text is extracted for indexing. The brief specifies no file-size caps.
5. **API- and MCP-native.** Agents should be able to run a full read/write loop without the UI. The UI remains necessary for trust, correction, and administration.
6. **Scoped agents, shared humans.** Humans in the workspace share content. Each agent key is limited to allowed spaces.

## 4. v1 scope

v1 ships one hosted workspace with:

- Pages
- Databases, records, properties, and relations
- Files with extracted text
- Search across those objects
- A thin human UI
- An MCP server and HTTP API
- Human accounts and scoped agent API keys
- Spaces as the permission boundary

### In scope

- Create, read, update, and archive pages, databases, records, and files
- Nested pages for organization
- Database properties and relations between records
- Attach files to pages and records
- Store original files in object storage and index extracted text
- Natural-language search with query rewriting, hybrid keyword/vector retrieval, and metadata-aware ranking
- MCP tools that perform the same operations as the API, scoped by agent key
- Human UI for search, browse, audit, correction, space management, key management, and rewrite-provider selection
- Activity history sufficient for a human to see what changed and which actor changed it
- Single-workspace deployment: Next.js frontend, Rust backend, fast Postgres, optional Redis, object storage
- Data model prepared for later multi-tenancy (`workspace_id` / `tenant_id` on core rows)

### Non-goals for v1

- Notion-class block editor, slash commands, or a full visual page canvas
- Multi-tenant SaaS billing, org signup, or customer isolation beyond the reserved tenant field
- Public sharing, guest access, or a published docs site
- Real-time collaborative editing
- Workflows, automations, or agent orchestration inside Neocean
- Import connectors for Notion, Drive, or email
- Per-page ACLs beyond space membership
- Mobile apps
- On-prem or self-hosted packaging

## 5. Content model

### Workspace

v1 has one workspace. Every object belongs to that workspace. Core tables carry a workspace identifier so a later multi-tenant release does not require a remodel.

### Spaces

A space is the permission and retrieval boundary inside the workspace.

- Humans in the workspace can access every space.
- An agent key is granted one or more spaces.
- Search, reads, and writes for an agent are filtered to those spaces.
- Pages, databases, and files live in exactly one space.

### Pages

A page is a titled document with a body.

- Body format for v1 is markdown. This is the working default until a later decision on blocks.
- Pages can nest under a parent page in the same space.
- Pages can link to database records and files.
- Pages store created/updated timestamps and actor (human user or agent key).

### Databases

A database is a typed table of records in a space.

- Properties include title, text, number, select, multi-select, date, checkbox, URL, and relation.
- A relation points at records in another database in the same space.
- Records can hold file attachments.
- Database schema is editable by humans and by agent keys that have write access to the space.

### Files

A file is an original blob plus extracted text.

- Originals live in object storage.
- Extracted text is indexed for search.
- Files can stand alone in a space or attach to a page or record.
- Images and PDFs are first-class. Other common document types should extract text when a reliable extractor exists; otherwise the file remains stored and searchable by filename and metadata.

### Provenance

Every write records:

- Actor type: human or agent
- Actor id
- Timestamp
- Space

Humans use this during audit. Agents can read it when deciding whether to trust a result.

## 6. Search and retrieval

Search retrieval is the most important part of Neocean. Pages, databases, files, MCP, and the UI exist so that a natural-language prompt can become a ranked result quickly and accurately.

### Query path

1. Accept a natural-language prompt from the Next.js UI or an MCP `search` call.
2. The Rust backend sends that prompt through one rewrite interface and receives a structured search query: rewritten text, optional filters, and ranking hints.
3. An admin toggles the active rewrite backend:
   - **DeepInfra** `Qwen/Qwen3.5-9B` (default)
   - **Groq** `openai/gpt-oss-20b`
4. The rewrite returns compact JSON quickly. DeepInfra Qwen3.5-9B keeps thinking off. Groq GPT-OSS 20B uses `reasoning_effort: "low"` and only `message.content`.
5. If the active rewrite provider fails, search falls back to the raw prompt against Postgres.
6. Postgres executes the search. Keyword retrieval and vector retrieval both run in Postgres, with space, object type, and other metadata applied as filters.
7. Fuse the streams and rank using free text and structured metadata together: space, object type, database properties, recency, and relations (see Ranking pipeline).
8. Cap per-source dominance, then optionally rerank the top candidates (see Result diversity and Reranking).
9. Return a ranked list with object type, title, snippet, space, score, and identifiers needed to fetch the full object.

The rewrite-and-search path must feel instant for interactive human use and cheap enough for repeated agent calls. Search is the fastest way to find something; browsing the tree is secondary.

### Ranking pipeline

Ranking runs in one Rust function over Postgres. It is rank-based fusion, not score-based. BM25/`ts_rank` scores and pgvector cosine distances are not on a comparable scale, so ranks are fused instead of attempting to normalize raw scores.

- **Two required streams in Postgres.** Lexical (BM25, e.g. `ts_rank_cd` over a `tsvector`) and vector (`pgvector` cosine). Both run server-side and each returns at most `poolLimit = max(limit * 2, 40)` rows.
- **Reciprocal Rank Fusion (RRF).** With `RRF_K = 60`:

  ```
  weighted   = w_lex * 1/(RRF_K + rank_lex) + w_vec * 1/(RRF_K + rank_vec)
  maxAttain  = active_weight * 1/(RRF_K + 1)
  fused      = weighted / maxAttain
  ```

  Default weights `w_lex = 0.4`, `w_vec = 0.6`. Weights are configuration, not constants: `w_lex`/`w_vec` and `RRF_K` are stored and tunable because the eval set will move them.
- **Per-query normalization by `maxAttainable` over active streams only.** `active_weight` sums the weights of the streams that actually returned results. A stream that is empty (embeddings disabled, vector index cold) must not penalize a result. This is the load-bearing detail: naive RRF silently degrades when one stream is silent.
- **Agreement bonus.** A result returned by more than one stream is boosted: `fused * (1 + 0.05 * (matched_streams - 1))`. Small on purpose; it breaks ties toward consensus without overriding a strong single-stream hit.
- **Deterministic tie-break.** Sort by descending fused score, then ascending best individual rank, then a stable object-id ordering, so identical inputs return identical order.
- **Metadata-aware adjustment.** Structured signals (space, object type, database properties, recency, relations) adjust the fused ordering after fusion. They do not replace the text streams; they refine them.
- **Optional relation stream (third stream).** Expand from the top lexical and vector hits along database relations and page links. This stream runs under a hard time budget (default 500 ms, env-tunable) with cancellation, and is skipped entirely when the budget is exhausted, returning lexical and vector results instead. In v1 this stream is optional and off by default; enable it only when the eval set shows it lifts ranking. It reuses existing relation edges; it does not add a separate graph store.

### Result diversity

Ranked results are capped per source container (page, database, or space) so one long page cannot dominate a result list. Default `maxPerSource = 3`. After the cap is applied, a backfill pass refills to `limit` from the remaining ranked pool, so diversity never shrinks the result count.

### Reranking

Reranking is a cross-encoder pass over the top fused candidates. It is in v1 but behind a flag (`RERANK_ENABLED`) that defaults off until an eval set exists.

- Rerank window: the top **20** fused candidates only.
- Output shape is fixed: an ordered list of candidates in, an ordered list out. The scoring model may change without changing callers.
- **Graceful degradation is required.** If the model fails to load, or errors partway through the window, return the fused ordering unchanged. A partially scored window must never be compared against fused scores, because the two are not comparable.
- The reranker scores object text (title plus body or extracted text). It does not re-score structured metadata; that work happens in fusion.

### Rewrite models

Query rewrite is a short structured task. It turns a natural-language prompt into a search query. Ranking still happens in Postgres.

v1 supports two hosted rewrite models behind one Rust interface:

| Role | Provider | Model ID | Notes |
| --- | --- | --- | --- |
| Default rewrite | DeepInfra | `Qwen/Qwen3.5-9B` | Live hosted model; JSON and function calling; thinking stays off |
| Alternate rewrite | Groq | `openai/gpt-oss-20b` | Production Groq model; strict JSON Schema; `reasoning_effort: "low"` |

An admin can switch the active model without a product rewrite. DeepInfra Qwen3.5-9B is the default because it is generally available. Groq GPT-OSS 20B is the faster production alternate.

Later rewrite-model swaps stay behind the same Rust rewrite contract: rewritten text, optional filters, and ranking hints. Changing the rewrite model must not change Postgres, MCP, UI, or content schema. Embedding-model changes remain separate because vector dimensions can change.

### Postgres as the fast retrieval store

Postgres is both the source of truth and the search engine for v1.

- Pages, records, extracted file text, metadata, and embeddings live in Postgres.
- Full-text indexes and vector indexes must be designed for low-latency hybrid search, not added as an afterthought.
- Authorization filters (workspace, allowed spaces, archived state) apply in the same query path that ranks results.
- The index is derived from source rows and can be rebuilt.

A separate search cluster is out of scope for v1 unless Postgres cannot meet the retrieval bar.

### Optional Redis cache

Redis is optional. When enabled, it caches hot retrieval artifacts such as rewritten queries, embedding lookups, and ranked result pages.

- Redis is never the source of truth.
- Cache entries are keyed by workspace, actor scope, query, and filters so one agent cannot read another key’s cached hits.
- Writes that change searchable content invalidate or expire affected entries.
- If Redis is down or unset, search still works against Postgres.

### Retrieval rules

- Agent search is limited to the key’s allowed spaces.
- Human search covers the whole workspace, with optional space filters.
- Deleted or archived objects do not appear in default results.
- File hits include extracted-text snippets when extraction succeeded.
- Structured filters (space, type, database, property) can constrain a natural-language query.
- The rewrite step may turn a vague prompt into keywords, filters, and synonyms; it must not bypass space scoping.
- The rewrite step rewrites one query. It does not generate multiple query variants to be fused (see Open questions: multi-query expansion).

### Why this is the differentiator

The Rust retrieval service, fast Postgres, optional Redis, and admin-toggle rewrite on DeepInfra Qwen3.5-9B or Groq GPT-OSS 20B are the core of the product. The Next.js UI and MCP server are how humans and agents reach that retrieval path.

## 7. MCP server and API

v1 requires an MCP server, hosted by the Rust backend. Agents write directly; there is no draft-and-approve queue.

Every MCP and API call authenticates with an agent key or a human session. Agent calls are authorized against the key’s allowed spaces. A call that names an object outside those spaces fails.

### Required MCP tools

| Tool | Purpose |
| --- | --- |
| `search` | Natural-language ranked retrieval across allowed spaces |
| `get_page` | Fetch a page by id |
| `create_page` | Create a page in an allowed space |
| `update_page` | Update title, body, parent, or links |
| `list_databases` | List databases in allowed spaces |
| `get_database` | Fetch schema and, optionally, records |
| `query_records` | Filter or search records in a database |
| `create_record` | Create a record |
| `update_record` | Update record properties |
| `upload_file` | Store a file and attach it when requested |
| `get_file` | Fetch file metadata and extracted text |

The HTTP API exposes the same operations for non-MCP clients.

### Write semantics

- Agent writes commit immediately.
- Humans can later edit or archive the result in the UI.
- There is no approval workflow in v1.
- Failed authorization does not leak object titles or snippets from disallowed spaces.

## 8. Human UI

The UI is intentionally thin.

Required surfaces:

- **Search:** the home view. Natural-language prompt, ranked results from the Rust retrieval path, filters for space and object type.
- **Browse:** space list, page tree, database table view, file list.
- **Object view:** read a page, record, or file, including extracted text and provenance.
- **Correct:** edit page markdown, record fields, and file metadata; archive objects.
- **Audit:** recent changes with actor and timestamp.
- **Admin:** manage spaces, human members, and agent keys, including which spaces a key can access. Admins can also toggle the active rewrite model between DeepInfra `Qwen/Qwen3.5-9B` and Groq `openai/gpt-oss-20b`.

Humans can create content in the UI. The UI should not grow into a Notion-class editor in v1.

## 9. Auth, access, and tenancy

### Humans

- Authenticated human users belong to the single workspace.
- All workspace humans can read and write every space in v1.
- Human login method is still open; the PRD requires authenticated sessions, not a specific identity provider.

### Agents

- Agents authenticate with API keys.
- Each key has a name, secret, allowed space list, and created/revoked timestamps.
- Keys can be read-only or read-write.
- A revoked key stops working immediately.

### Tenancy

- v1 is single-workspace.
- Persist a workspace/tenant identifier on core records, keys, and files.
- Do not build org signup, billing, or cross-tenant admin in v1.

## 10. Architecture

v1 is a hosted cloud system with a clear split: Next.js for the human UI, Rust for retrieval, API, and MCP.

- **Frontend:** Next.js. Search is the home view. The frontend talks to the Rust backend; it does not query Postgres directly.
- **Backend:** Rust. Owns the HTTP API, MCP server, auth checks, query rewrite, hybrid search, ranking, writes, and file extraction jobs.
- **Source of truth and search:** Postgres, tuned for fast reads and hybrid retrieval. Keyword indexes and vector embeddings live here with pages, databases, records, relations, spaces, users, keys, and activity.
- **Cache:** optional Redis for rewritten queries and hot ranked results. Postgres remains authoritative.
- **Files:** object storage for original uploads. Extracted text is written back to Postgres for indexing.
- **Prompt to search query:** one Rust rewrite interface with an admin toggle between DeepInfra `Qwen/Qwen3.5-9B` (default) and Groq `openai/gpt-oss-20b`. DeepInfra thinking stays off. Groq uses `reasoning_effort: "low"` and only `message.content`. Provider failure falls back to the raw prompt. Rewrite-model changes stay behind the same rewrite contract and do not change schema.
- **Embeddings / optional rerank:** provider chosen at implementation time; results stored or applied by the Rust backend.

Postgres remains the source of truth. Redis, when present, is a speed layer. The search index is derived and rebuildable.

The Next.js app can be hosted on Vercel. The Rust backend runs as a hosted service that can keep persistent connections to Postgres and Redis.

## 11. Success metrics

v1 is successful if agents can use Neocean as their knowledge system and humans can trust what they find.

| Metric | v1 intent |
| --- | --- |
| Retrieval quality | For a held-out set of natural-language questions, the needed object appears in the top results often enough that agents can complete the task without browsing. Measured as Recall@k and nDCG@10 on the eval set |
| Rerank lift | nDCG@10 with reranking on versus off, on the same eval set. Reranking ships enabled only if it lifts the number |
| Degradation check | When the vector stream is empty (embeddings off, index cold), lexical-only search still returns the expected top result. Fusion must not collapse because a stream is absent |
| Time to first useful result | Rewrite plus Postgres retrieval returns a usable ranked list quickly enough for interactive agent and human use, with Redis optional for repeat queries |
| Agent task completion | An agent with a scoped key can search, read, write, and attach files through MCP without the UI |
| Human correction rate | Humans can find and fix bad agent writes; correction volume is visible so quality can be judged |
| Authorization correctness | Agent keys never retrieve or mutate objects outside allowed spaces |
| Auditability | A human can see who wrote or changed an object and when |

Exact numeric thresholds should be set once a retrieval eval set exists. The product requirement is that ranking quality is measurable, not assumed. Recall@k, nDCG@10, and the rerank-lift delta are the three numbers that decide whether the default weights and the rerank flag are correct.

## 12. Open questions

These do not block the PRD. They do affect implementation:

1. **Page format:** markdown is the v1 default. Confirm whether any block structure is required later.
2. **Embeddings and rerank providers:** which services handle embeddings and optional rerank.
3. **Human login:** email magic link, Google, or another provider.
4. **File extraction coverage:** which file types must extract text in v1 beyond PDF and plain text.
5. **Eval set:** the first corpus and questions used to judge ranking quality.
6. **Rust host:** where the Rust backend runs in the cloud, with persistent Postgres and optional Redis connections.

### Deferred: multi-query expansion

Multi-query expansion is deliberately out of v1 scope. The technique generates several LLM reformulations of a prompt, plus extracted entities and temporal hints, runs retrieval for each, and fuses the results.

Deferred because it conflicts with two v1 constraints. It widens the locked rewrite contract (see Rewrite models): the contract returns one rewritten query, and expansion would make it return N variants plus entities. It also multiplies retrieval cost by the number of reformulations, which cuts against the §6 goal that search feel instant and stay cheap for repeated agent calls.

Revisit only after the eval set exists and only if RRF fusion with the two required streams proves insufficient. Because the rewrite boundary stays narrow, expansion can later become an internal step behind the same search API without changing MCP, the UI, or the content schema.

Rewrite models are locked: admin toggles DeepInfra `Qwen/Qwen3.5-9B` (default) or Groq `openai/gpt-oss-20b`. Later rewrite-model swaps do not change schema.

## 13. v1 acceptance

Neocean v1 is ready when all of the following are true:

- A human can sign in to the hosted app, search the workspace, open a result, and correct it.
- A human can create spaces and issue an agent key limited to selected spaces.
- An agent with that key can search, create and update pages and records, upload a file, and retrieve it through MCP.
- The same agent cannot read or write a space outside the key’s grant.
- Uploaded files keep the original blob and, when extraction works, are findable by extracted text.
- A natural-language prompt is rewritten into a search query through the active model, DeepInfra `Qwen/Qwen3.5-9B` or Groq `openai/gpt-oss-20b`, then executed as ranked hybrid retrieval in Postgres.
- Lexical and vector streams are fused by RRF with per-active-stream normalization; when the vector stream is empty, lexical-only results still rank correctly.
- Reranking can be toggled, and a reranker failure falls back to the fused ordering without error.
- An admin can toggle the rewrite model. If rewrite fails, search still runs on the raw prompt.
- Redis can be enabled as a cache and can be left off without breaking search.
- The Next.js UI and MCP clients both reach search through the Rust backend.
- Pages, databases, files, and search all work in the single hosted workspace.
