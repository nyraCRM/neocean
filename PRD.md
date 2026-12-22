# Neocean v1 Product Requirements Document

**Product:** Neocean  
**Status:** Draft for v1  
**Date:** 2026-12-21  
**Source brief:** Search-First Knowledge Workspace Brief (Neocean / PSRI), Supermemory space `Neocean`

## 1. Problem

Traditional knowledge tools are built around humans authoring pages in a rich block editor. That model weakens when most content is already written by AI agents. The expensive surface becomes a heavy editor, while the real bottleneck is finding the right page, record, or file from an imprecise natural-language request.

Teams still need familiar workspace objects: pages, databases, files, and search. They do not need a heavy block-based authoring canvas as the center of the product.

Neocean is a search-first knowledge system. Agents create and update content through MCP and API. Humans search, browse, correct, and audit. Ranked retrieval is the default path for both.

## 2. Users and jobs to be done

### Primary user: AI agents

Agents are the main authors and the main readers.

Jobs:

- Find the most relevant pages, records, and files for a task without writing a precise query.
- Get an answer to a natural-language question, with each claim sourced to the original object and, when the object has one, the section.
- Read a retrieved object in a form that is complete enough to act on.
- Create, update, and delete pages, database records, and files directly through MCP, within the grants on their key.
- Stay inside the spaces their API key is allowed to touch.

### Secondary user: humans

Humans share one workspace. They are not the main authors.

Jobs:

- Search and browse what agents wrote.
- Read a sourced answer to a question, and open the cited document and section.
- Audit provenance: who or which agent wrote this, and when.
- Correct or override agent-written content when it is wrong.
- Undo a bad agent write by restoring a previous version.
- Restore a deleted object from trash.
- Mark a page, record, or file as checked.
- Manage spaces, membership, and scoped agent keys.
- Write content themselves when needed.

## 3. Product principles

1. **Search-first, not editor-first.** The main path is fast search in the UI or an MCP `search` call. The human UI exists to browse, correct, and audit.
2. **Ranking over authoring chrome.** Query rewriting and hybrid retrieval matter more than a sophisticated editor. Users and agents will not write precise queries.
3. **Answers stay sourced.** A question is answered from retrieved text. Every sentence of that answer cites the original object, and the section when the object has headings. An unsourced sentence is not an answer.
4. **Dual content model.** Free-text pages and structured database records both exist, and both influence ranking.
5. **Original files stay intact.** PDFs, images, and other uploads are stored as-is. Text is extracted for indexing. The brief specifies no file-size caps.
6. **API- and MCP-native.** Agents should be able to run a full read, write, and delete loop without the UI, when the key is granted those actions. The UI remains necessary for trust, correction, and administration.
7. **Scoped agents, shared humans.** Humans in the workspace share content. Each agent key is limited to allowed spaces, and to the read, write, and delete grants on that key.

## 4. v1 scope

v1 ships one hosted workspace with:

- Pages
- Databases, records, properties, and relations
- Files with extracted text
- Search across those objects
- A thin human UI
- An MCP server and HTTP API
- Human accounts that sign in with a userid and password, and scoped agent API keys
- Spaces as the permission boundary

### In scope

- Create, read, update, and delete pages, databases, records, and files
- Nested pages and tables: a table can live inside a page or under a row, and a page can live under a page or under a row, to any depth in the same space
- Database properties and relations between records
- Attach files to pages and records
- Store original files in object storage and index extracted text
- Natural-language search with query rewriting, hybrid keyword/vector retrieval, and metadata-aware ranking
- Sourced answers to questions: quoted from retrieved objects, cited to the original document and, when possible, the section
- MCP tools for read (including search), write, and delete, scoped by agent key. An admin grants each of those three actions on each key
- Human sign-in with userid and password; passwords stored as argon2id hashes
- Human UI for sign-in, search, browse, a sidebar page tree, trash, object history, verification, audit, correction, space management, key management, and rewrite-provider selection
- v1 stays one workspace. The sidebar shows that workspace, then each space, then the pages and subpages a human can open
- Activity history sufficient for a human to see what changed and which actor changed it
- Humans can view version history and restore a previous version of a page, database schema, record, or file metadata
- Delete moves the object and its descendants to trash. Humans can restore them. Agents cannot
- Humans can mark a page, record, or file verified
- Search hits and fetch responses include the verified mark
- Single-workspace deployment from GitHub to Railway: Next.js frontend, Rust backend, Postgres, optional Redis, object storage
- Data model prepared for later multi-tenancy (`workspace_id` / `tenant_id` on core rows)

### Non-goals for v1

- Rich block editor, slash commands, or a full visual page canvas
- Multi-tenant SaaS billing, org signup, or customer isolation beyond the reserved tenant field
- Public sharing, guest access, or a published docs site
- Real-time collaborative editing
- Workflows, automations, or agent orchestration inside Neocean
- Import connectors for external wikis, Drive, or email
- Per-page ACLs beyond space membership
- Mobile apps
- On-prem or self-hosted packaging

## 5. Content model

### Workspace

v1 has one workspace. Every object belongs to that workspace. Core tables carry a workspace identifier so a later multi-tenant release does not require a remodel.

The signed-in sidebar shows this one workspace. Under it, a human sees each space and can open the pages and subpages in that space. Multiple workspaces, and a switcher between them, are out of scope for v1.

### Spaces

A space is the permission and retrieval boundary inside the workspace.

- Humans in the workspace can access every space.
- An agent key is granted one or more spaces, and any combination of read, write, and delete.
- Search, reads, writes, and deletes for an agent are filtered to those spaces, and to the key’s action grants.
- Pages, databases, records, and files live in exactly one space.

### Nesting

Pages and databases share one parent tree inside a space. Nesting is recursive.

- A page or a database has one parent: the space root, a page, or a record.
- A table can live inside a document: its parent is that page.
- A page can live under a table row: its parent is that record.
- A table can live under a row, and a page can live under a page. Children of those children follow the same rule, with no extra depth cap in v1.
- A record belongs to exactly one database. The record is the row. Child pages and child tables hang off that row.
- Parent and child stay in the same space. A move that would cross spaces fails.
- A parent cannot be moved under itself or under one of its descendants.
- Opening a page shows its body, then its child pages and child tables. Opening a record shows its properties, then its child pages and child tables. Opening a table shows its rows; a row opens the record.
- Search still returns the nested object itself. The hit and any citation include the parent path, so a human or agent can see where it sits.
- Deleting a page, database, or record also removes its descendants from default search and browse. Those objects go to trash. A deleted file still keeps the original blob. Humans restore from trash; agents cannot.

### Pages

A page is a titled document with a body.

- Body format for v1 is markdown. This is the working default until a later decision on blocks.
- Pages can link to database records and files.
- Pages store created/updated timestamps and actor (human user or agent key).
- Markdown headings are the section boundary. A search hit or citation on a page names the nearest heading above the matched text, when the page has headings. Heading anchors are stable enough that a citation can open the page at that section.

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
- A PDF keeps the original blob. Text is extracted and indexed. If extraction fails, the PDF stays stored and searchable by filename.
- A CSV keeps the original blob. The CSV text is indexed as extracted text, so search can match a cell value. The file is not turned into a database in v1.
- An image keeps the original blob. v1 does not extract text from an image. The image stays stored and searchable by filename and metadata. A human can open and view it.
- When extraction keeps headings or page breaks, a file hit or citation names that section or page. When it does not, the citation names the file.

### Provenance

Every write records:

- Actor type: human or agent
- Actor id
- Timestamp
- Space

Humans use this during audit. Agents can read it when deciding whether to trust a result.

### Version history

Every create and every content update stores a snapshot.

- A page snapshot is title and body. A database snapshot is title and schema. A record snapshot is title and properties. A file snapshot is filename and metadata. A metadata edit does not copy the file blob.
- Each snapshot records actor type, actor id, and timestamp.
- A signed-in human can open history on the object and restore one snapshot. The restore writes a new snapshot and a new provenance record. History is not rewritten.
- History is a human UI and HTTP read. MCP fetch returns the current object only. Agent keys cannot list history or roll back a version.

### Trash and restore

Delete is a soft delete. The object and its descendants leave default search, browse, and agent fetch.

- Humans see trash, filtered by space. Each row is the deleted root, with actor and time.
- Restore returns the root and the descendants deleted in that same operation, then reindexes them for search. Objects deleted earlier stay deleted.
- Restore fails if the parent is still deleted, or if the parent would cross spaces.
- A descendant whose parent is still in trash cannot be restored on its own until the parent is restored.
- Only a signed-in human can list trash or restore. An agent key, including one with delete, cannot.
- v1 has no retention window and no permanent purge. Deleted file blobs stay stored.

### Verification

A human can mark a page, record, or file as checked.

- The mark stores the human and the time: `verified`, `verified_at`, and `verified_by`.
- A later title, body, property, or file-metadata write clears the mark. Moving the object does not.
- Agents cannot set or clear verification.
- Search hits and fetch responses include the mark, so an agent can decide whether to trust a result.
- Databases are not verified in v1.

## 6. Search and retrieval

Search retrieval is the most important part of Neocean. Pages, databases, files, MCP, and the UI exist so that a natural-language prompt can become a ranked result quickly and accurately. When the prompt is a question, search also returns an answer. That answer is taken from the retrieved objects and cites those objects.

### Query path

1. Accept a natural-language prompt from the Next.js UI or an MCP `search` call.
2. The Rust backend sends that prompt through one rewrite interface and receives a structured search query: rewritten text, optional filters, and ranking hints.
3. An admin toggles the active rewrite backend:
   - **DeepInfra** `Qwen/Qwen3.5-9B` (default)
   - **Groq** `openai/gpt-oss-20b`
4. The rewrite returns compact JSON quickly. DeepInfra Qwen3.5-9B keeps thinking off. Groq GPT-OSS 20B uses `reasoning_effort: "low"` and only `message.content`.
5. If the active rewrite provider fails, search falls back to the raw prompt against Postgres.
6. Postgres executes the search. Keyword retrieval and vector retrieval both run in Postgres, with space, object type, and other metadata applied as filters.
7. Fuse the streams and rank using free text and structured metadata together: space, object type, database properties, recency, relations, and verification (see Ranking pipeline).
8. Cap per-source dominance, then optionally rerank the top candidates (see Result diversity and Reranking).
9. Return a ranked list with object type, title, snippet, space, score, section when known, parent path when nested, the verified mark, and identifiers needed to fetch the full object.
10. When the prompt asks a question and retrieval found supporting text, also return an answer. The answer quotes retrieved text. It does not paraphrase past the cited passage in v1. Each quoted span carries a citation: object type, title, id, and section heading or file page when that locator exists. A span with no citation is dropped. If nothing retrieved supports an answer, return the ranked list only.

The rewrite-and-search path must feel instant for interactive human use and cheap enough for repeated agent calls. Search is the fastest way to find something; browsing the tree is secondary. Answer assembly runs after ranking, on the already-authorized hits, and must not delay the ranked list when it fails: return the list, omit the answer.

### Sourced answers

Ranking finds the objects. The answer quotes them.

- **Extractive in v1.** The answer text is copied from page bodies, record fields, or extracted file text that already passed ranking and authorization. A later generative answer, if added, still has to cite the same objects and sections; it must not replace this contract.
- **Citation target.** A page citation names the page and the markdown heading above the quoted span, when the page has headings. A file citation names the file and the extracted heading or PDF page when extraction kept that locator. A record citation names the database and the record; records have no section.
- **Section after ranking.** Ranking stays at object level. After a hit is authorized, the backend locates the best matching span in that object's text and attaches the heading or page above it. A separate chunk index is not required for v1.
- **Same scope as search.** Citations use only objects the caller can already see. A citation never names a title, snippet, or section from a disallowed space.
- **Open the source.** A citation is enough to fetch the object and, when a section exists, to land on that section. Humans click it in the UI. Agents call `get_page`, `get_file`, or the record read with the cited id.

The rewrite contract stays a rewrite. Answer assembly is a separate step after retrieval. It does not widen the rewrite JSON.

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
- **Metadata-aware adjustment.** Structured signals (space, object type, database properties, recency, relations, verification) adjust the fused ordering after fusion. They do not replace the text streams; they refine them. A verified page, record, or file moves up. An unverified object is not penalized below its fused rank. The verification weight is configuration, stored with the other ranking settings, and decided when the eval set exists.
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
- Authorization filters (workspace, allowed spaces, deleted state) apply in the same query path that ranks results.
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
- Deleted objects do not appear in default results. Humans looking at trash are not running default search.
- Each hit includes `verified`, `verified_at`, and `verified_by` when the object is a page, record, or file.
- Authorization still happens inside the ranking query. Verification does not widen who can see a hit.
- File hits include extracted-text snippets when extraction succeeded.
- Each hit includes the section heading or file page when that locator can be recovered from the matched span.
- Each nested hit includes its parent path.
- An answer, when returned, is made only of cited spans from those hits.
- Structured filters (space, type, database, property) can constrain a natural-language query.
- The rewrite step may turn a vague prompt into keywords, filters, and synonyms; it must not bypass space scoping.
- The rewrite step rewrites one query. It does not generate multiple query variants to be fused (see Open questions: multi-query expansion).

### Why this is the differentiator

The Rust retrieval service, fast Postgres, optional Redis, and admin-toggle rewrite on DeepInfra Qwen3.5-9B or Groq GPT-OSS 20B are the core of the product. The Next.js UI and MCP server are how humans and agents reach that retrieval path.

## 7. MCP server and API

v1 requires an MCP server, hosted by the Rust backend. Agents write directly; there is no draft-and-approve queue.

Every MCP and API call authenticates with an agent key or a human session. Agent calls are authorized against the key’s allowed spaces and against the key’s action grants: read, write, and delete. A call that names an object outside those spaces fails. A call whose action is not granted on the key fails. Failed authorization does not leak object titles or snippets.

### Required MCP tools

MCP offers three services. An admin grants each service on each key.

| Service | Grant | Tools |
| --- | --- | --- |
| Read | `read` | `search`, `get_page`, `list_databases`, `get_database`, `query_records`, `get_record`, `get_file` |
| Write | `write` | `create_page`, `update_page`, `create_database`, `update_database`, `create_record`, `update_record`, `upload_file` |
| Delete | `delete` | `delete_page`, `delete_database`, `delete_record`, `delete_file` |

| Tool | Purpose |
| --- | --- |
| `search` | Natural-language ranked retrieval across allowed spaces. When the prompt is a question, the same call returns a sourced answer with citations to object and section. Hits include the verified mark |
| `get_page` | Fetch a page by id, including child pages and child tables. Heading anchors let a search citation open the page at a section. The response includes the verified mark |
| `create_page` | Create a page in an allowed space. Parent may be the space root, a page, or a record |
| `update_page` | Update title, body, parent, or links |
| `delete_page` | Delete a page and its descendants. They leave default search and browse |
| `list_databases` | List databases in allowed spaces, including nested ones |
| `get_database` | Fetch schema and, optionally, records |
| `create_database` | Create a table in an allowed space. Parent may be the space root, a page, or a record |
| `update_database` | Update title, schema, or parent |
| `delete_database` | Delete a table, its records, and their descendants. They leave default search and browse |
| `query_records` | Filter or search records in a database |
| `get_record` | Fetch a record, its properties, and its child pages and tables. The response includes the verified mark |
| `create_record` | Create a record |
| `update_record` | Update record properties |
| `delete_record` | Delete a record and its descendants. They leave default search and browse |
| `upload_file` | Store a file and attach it when requested |
| `get_file` | Fetch file metadata and extracted text. The response includes the verified mark |
| `delete_file` | Delete a file. It leaves default search and browse. The original blob stays stored |

The HTTP API exposes the same operations for non-MCP clients. Version history, trash listing, restore, rollback, and verification are human session operations on that API. They are not MCP tools in v1. An agent cannot read a trashed object.

### Write semantics

- Agent writes commit immediately.
- Humans can later edit or delete the result in the UI.
- There is no approval workflow in v1.
- Failed authorization does not leak object titles or snippets from disallowed spaces.
- A deleted object does not appear in default search or browse. Delete is the v1 removal path for agents and humans. The object goes to trash. Only a human can restore it.
- Restore, rollback, history, and verification are human-only. An agent key cannot perform them, including a key granted delete.

### Key grants

- Read, write, and delete are independent. A key may have any combination, including read without write, write without delete, or delete without write.
- A key with no grants can authenticate and still cannot call a tool.
- Read covers search and every get, list, and query tool.
- Write covers create, update, and upload. Write does not include delete.
- Delete covers `delete_page`, `delete_database`, `delete_record`, and `delete_file`.
- Space grants still apply. A write or delete outside the key’s spaces fails even when the action is granted.

## 8. Human UI

The UI is intentionally thin.

Required surfaces:

- **Search:** the home view. Natural-language prompt, a sourced answer when the prompt is a question, ranked results from the Rust retrieval path, filters for space and object type. Each result shows the verified mark when the object is checked. Each answer citation opens the original object, and the section when one is cited.
- **Sidebar:** the one workspace, then each space, then that space’s pages and subpages. A human clicks a page to open it. Tables stay in the mixed tree. Files stay a separate list. Collapsing the sidebar hides the tree; it does not remove the pages.
- **Browse:** space list and one mixed tree of pages and tables, including tables inside pages and pages under rows. Files stay a separate list. A table opens as records; a row opens the record. A human who is not sure where to start can open a space, see the page tree, and create a page, table, or file there.
- **Object view:** read a page, record, table, or file, including extracted text, provenance, nested children, version history, restore of a previous version, and verify or clear on a page, record, or file.
- **Correct:** edit page markdown, record fields, and file metadata; delete objects.
- **Trash:** list deleted roots, filtered by space, and restore them. Restore brings back the descendants deleted with that root.
- **Audit:** recent changes with actor and timestamp. Rows include restored, rolled back, verified, and unverified, as well as created, updated, and deleted.
- **Admin:** manage spaces, human members, and agent keys, including which spaces a key can access and whether that key may read, write, and delete. Admins can also toggle the active rewrite model between DeepInfra `Qwen/Qwen3.5-9B` and Groq `openai/gpt-oss-20b`.

Humans can create content in the UI. The UI should not grow into a full block editor in v1.

## 9. Auth, access, and tenancy

### Humans

- Authenticated human users belong to the single workspace.
- All workspace humans can read, write, and delete in every space in v1. Humans can also view history, roll back a version, list trash, restore, and verify.
- A human signs in with a userid and a password. There is no magic link, Google login, or public signup in v1.
- An admin creates the human account and sets the userid and initial password. An admin can later set a new password on that account.
- The password is hashed with argon2id before it is stored. The backend never stores, logs, or returns the plaintext password. Login sends the password to the Rust backend over TLS; the frontend never hashes or stores it.
- A successful sign-in starts an authenticated session. A failed sign-in returns one message: "User id or password is incorrect." It does not say which field was wrong.
- Sign-out ends the session. A request with no valid session cannot search, read, write, or delete.

### Agents

- Agents authenticate with API keys.
- Each key has a name, secret, allowed space list, read grant, write grant, delete grant, and created/revoked timestamps.
- An admin sets read, write, and delete independently on each key.
- A revoked key stops working immediately.
- A call that needs a grant the key does not have fails. The failure does not leak object titles or snippets.

### Tenancy

- v1 is single-workspace.
- Persist a workspace/tenant identifier on core records, keys, and files.
- Do not build org signup, billing, or cross-tenant admin in v1.

## 10. Architecture

v1 is a hosted cloud system with a clear split: Next.js for the human UI, Rust for retrieval, API, and MCP.

- **Frontend:** Next.js. Search is the home view. The frontend talks to the Rust backend; it does not query Postgres directly.
- **Backend:** Rust. Owns the HTTP API, MCP server, auth checks, query rewrite, hybrid search, ranking, writes, and file extraction jobs.
- **Source of truth and search:** Postgres, tuned for fast reads and hybrid retrieval. Keyword indexes and vector embeddings live here with pages, databases, records, relations, spaces, users, keys, activity, version snapshots, and verification marks.
- **Cache:** optional Redis for rewritten queries and hot ranked results. Postgres remains authoritative.
- **Files:** object storage for original uploads. Extracted text is written back to Postgres for indexing.
- **Prompt to search query:** one Rust rewrite interface with an admin toggle between DeepInfra `Qwen/Qwen3.5-9B` (default) and Groq `openai/gpt-oss-20b`. DeepInfra thinking stays off. Groq uses `reasoning_effort: "low"` and only `message.content`. Provider failure falls back to the raw prompt. Rewrite-model changes stay behind the same rewrite contract and do not change schema.
- **Embeddings / optional rerank:** provider chosen at implementation time; results stored or applied by the Rust backend.

Postgres remains the source of truth. Redis, when present, is a speed layer. The search index is derived and rebuildable.

### Deployment

v1 deploys from GitHub to Railway. Vercel is not the host.

- Connect the GitHub repo to Railway. A push to the deploy branch builds and releases.
- Railway runs the Next.js frontend and the Rust backend as separate services.
- Railway Postgres is the hosted database. It must provide `pgvector`. Optional Redis is a Railway Redis service.
- The frontend talks to the Rust backend URL. It still does not query Postgres.
- The Rust service keeps persistent connections to Postgres and Redis.
- Secrets stay in Railway environment variables: `DATABASE_URL`, optional `REDIS_URL`, rewrite-provider keys, and session secrets.
- Original files use object storage. A Railway volume is enough for v1 until a separate object store is chosen.

v1 skips a local backend. The workspace is single-user for now, so development and first use run against Railway production. Do not block coding on local Postgres or Docker.

## 11. Success metrics

v1 is successful if agents can use Neocean as their knowledge system and humans can trust what they find.

| Metric | v1 intent |
| --- | --- |
| Retrieval quality | For a held-out set of natural-language questions, the needed object appears in the top results often enough that agents can complete the task without browsing. Measured as Recall@k and nDCG@10 on the eval set |
| Answer citation | For the same questions, a returned answer quotes retrieved text, every span cites an object the caller can read, and the cited section matches the span when the object has headings. An answer with an unsourced span fails |
| Rerank lift | nDCG@10 with reranking on versus off, on the same eval set. Reranking ships enabled only if it lifts the number |
| Degradation check | When the vector stream is empty (embeddings off, index cold), lexical-only search still returns the expected top result. Fusion must not collapse because a stream is absent |
| Time to first useful result | Rewrite plus Postgres retrieval returns a usable ranked list quickly enough for interactive agent and human use, with Redis optional for repeat queries |
| Agent task completion | An agent with a scoped key can search, read, write, delete, and attach files through MCP without the UI, when those grants are on the key |
| Human correction rate | Humans can find and fix bad agent writes; correction volume is visible so quality can be judged |
| Undo and restore | A human can restore a deleted object and roll back a bad write |
| Verification ranking | On the eval set, once it exists, a verified object ranks above an otherwise equal unverified object |
| Authorization correctness | Agent keys never retrieve or mutate objects outside allowed spaces, and never perform read, write, or delete unless that grant is on the key. Agent keys cannot restore, roll back, or verify |
| Auditability | A human can see who wrote or changed an object and when |

Exact numeric thresholds should be set once a retrieval eval set exists. The product requirement is that ranking quality is measurable, not assumed. Recall@k, nDCG@10, and the rerank-lift delta are the three numbers that decide whether the default weights and the rerank flag are correct.

## 12. Open questions

These do not block the PRD. They do affect implementation:

1. **Page format:** markdown is the v1 default. Confirm whether any block structure is required later.
2. **Embeddings and rerank providers:** which services handle embeddings and optional rerank.
3. **File extraction coverage:** which file types must extract text in v1 beyond PDF and plain text.
4. **Eval set:** the first corpus and questions used to judge ranking quality.
Human login is locked: userid and password, password stored as an argon2id hash. Deploy is locked: GitHub to Railway for the frontend, backend, and Postgres.

### Deferred: multi-query expansion

Multi-query expansion is deliberately out of v1 scope. The technique generates several LLM reformulations of a prompt, plus extracted entities and temporal hints, runs retrieval for each, and fuses the results.

Deferred because it conflicts with two v1 constraints. It widens the locked rewrite contract (see Rewrite models): the contract returns one rewritten query, and expansion would make it return N variants plus entities. It also multiplies retrieval cost by the number of reformulations, which cuts against the §6 goal that search feel instant and stay cheap for repeated agent calls.

Revisit only after the eval set exists and only if RRF fusion with the two required streams proves insufficient. Because the rewrite boundary stays narrow, expansion can later become an internal step behind the same search API without changing MCP, the UI, or the content schema.

Rewrite models are locked: admin toggles DeepInfra `Qwen/Qwen3.5-9B` (default) or Groq `openai/gpt-oss-20b`. Later rewrite-model swaps do not change schema.

## 13. v1 acceptance

Neocean v1 is ready when all of the following are true:

- A human can sign in with a userid and password, search the workspace, read a sourced answer, open the cited document and section, and correct the object. A wrong userid or password does not start a session. The stored password is an argon2id hash, not the plaintext.
- A human can create spaces and issue an agent key limited to selected spaces, with read, write, and delete granted independently.
- An agent with a key granted read, write, and delete can search, create, update, and delete pages, tables, and records, upload a file, and retrieve it through MCP. The agent can put a table inside a page and a page under a row.
- The same agent cannot read, write, or delete in a space outside the key’s grant.
- A key granted only read can search and fetch, and cannot create, update, or delete. A key granted write but not delete can create and update, and cannot delete.
- Uploaded files keep the original blob and, when extraction works, are findable by extracted text.
- A natural-language prompt is rewritten into a search query through the active model, DeepInfra `Qwen/Qwen3.5-9B` or Groq `openai/gpt-oss-20b`, then executed as ranked hybrid retrieval in Postgres.
- A question returns an answer quoted from retrieved objects. Each span cites the original object, and the section or file page when that locator exists. Opening the citation lands on that object.
- Lexical and vector streams are fused by RRF with per-active-stream normalization; when the vector stream is empty, lexical-only results still rank correctly.
- Reranking can be toggled, and a reranker failure falls back to the fused ordering without error.
- An admin can toggle the rewrite model. If rewrite fails, search still runs on the raw prompt.
- Redis can be enabled as a cache and can be left off without breaking search.
- The Next.js UI and MCP clients both reach search through the Rust backend.
- Pages, databases, files, and search all work in the single hosted workspace.
- A table can be nested inside a page, and a page can be nested under a row. Further nesting of pages and tables works in the same space. Search finds the nested object and shows its parent path.
- A human can open history on a page an agent changed, restore the previous body, and see that restore in audit.
- A human can delete a page, find it in trash, restore it, and find it again in search with its descendants.
- An agent key, including one with delete, cannot restore, roll back, or verify.
- A human can verify a page. Search returns the verified mark. A later agent edit clears it.
