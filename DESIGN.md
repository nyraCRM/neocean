# Neocean v1 Design Document

**Product:** Neocean  
**Status:** Draft for v1  
**Date:** 2026-12-20  
**Kind:** software (developer tool / agent-first knowledge workspace)  
**Sources:** [PRD.md](PRD.md) sections 2, 3, 6, 8; [AGENTS.md](AGENTS.md) sections 3 and 4. When this file and the PRD disagree, the PRD wins.

## 1. What this file decides

This file specifies the human UI. The PRD says what the product does. This file says how a person sees it, moves through it, and reads it.

v1 ships one signed-in workspace. There is no public marketing site, no published docs site, and no guest view (PRD section 4). The finish-gate page, if a later public page is asked for, is a separate build. This document is the design of the app.

The bar is a professional company tool: the work is on the screen, the search field is the first thing a person can use, and nothing decorative sits between a prompt and a ranked result. Search retrieval is the product. The UI exists so a human can find, read, correct, and audit what agents wrote.

## 2. Authority and conflicts

The PRD wins over this file. Flag the conflict; do not silently pick a side.

Two standing conflicts, decided here so a later agent does not re-open them:

1. **Search over polish.** A prior product decision, recorded in Supermemory, is that search is prioritised over visual polish. Marketing-page rules that fill a screen with a hero collage, a scroll-held chapter, or a shader ground fight that decision. On the signed-in app, those rules do not apply.
2. **The human UI stays thin.** Search, browse, object view, correct, audit, admin. It does not grow into an editor, a canvas, or a dashboard of charts.

Rules from the design-taste skill that still apply, because they make a tool readable: one palette, one type pairing, one button style, visible focus, 44px tap targets, sentence case, contrast, no invented proof, no violet, hover that answers the pointer, reduced-motion rest.

Rules from that skill that apply only if a public page is later requested: one section per screen, a dealt marketing hero, a dealt moment, a public footer, a phone action bar.

## 3. Kind, buyer, action

| Field | Value |
| --- | --- |
| Page type / site-kind / kind | software / software / software |
| Trade | developer tool (MCP, API keys, ranked retrieval) |
| What it is | A search-first knowledge workspace. Agents write pages, records, and files. Humans search, browse, correct, and audit. |
| Who uses the UI | Humans in the single workspace. Agents use MCP and do not need the UI. |
| Who it is not for | Teams that want a Notion-class block editor, public sharing, or a published docs site. |
| Main action | Search the workspace |
| Radius | sharp (developer tool) |
| Voice | technical-dry: exact, not cold; the product as the subject; house words from the PRD (space, page, record, file, agent key, provenance) |

Voice card (for agents writing UI copy, never printed on a screen):

```
Voice: technical-dry
Pairs: exact, not cold; sure, not loud; dry only in the empty state
Person: "you" for what the human does; the product is the subject in status lines
Sentences: mostly 8 to 16 words
Humour: none
House words: workspace, space, page, record, file, agent key, provenance, rewrite
Never: seamless, unlock, elevate, a pun on Neocean, invented customer counts
```

## 4. Locked deal

Dealt 2026-12-20 from the design-taste skill, then revised the same day when the Neocean logo arrived. On 2026-12-21 the signed-in UI was rebuilt to follow the Supermemory Console chrome: collapsible sidebar, Geist, 14px body, 10px cards, table lists. The same day the chrome moved onto Astryx, keeping that inspiration, the Neocean logo, Geist, the white ground, the `#f5f5f5` sidebar, coral current-nav, and ink primary buttons. Do not redraw the logo. Do not copy Supermemory product surfaces (playground, memory graph, billing, connectors).

**Plan line**

```
kind: software
deal: console chrome (white ground, #f5f5f5 sidebar, Geist + Geist Mono, 10px cards) · coral accent #e25f50 from the logo · ink primary buttons · mark: client logo assets/logo.png
superseded: palette white-link-blue · mark dots
marketing-only, held for a later public page: hero triptych · nav-cards re-dealt to nav-centre (no photographs) · footer-columns · close-word · rhythm surface-pairs · moment pinned-chapters · effect grain-gradient
```

Logo: `assets/logo.png`. A 128×128 PNG with a transparent ground. A circular navy badge holding two coral circular marks side by side. Use the file as given. In the rail it sits at 28×28 beside the word Neocean. Do not recolour it, split the two marks, or substitute a drawn mark.

Palette from the logo, through `start.mjs brand`, with the action darkened so it passes 3:1 on the white ground:

| Token | Value | Use |
| --- | --- | --- |
| `--p-bg` | `#ffffff` | page ground |
| `--p-surface` | `#f2f3f5` | side rail, result-row hover, filter bar |
| `--p-ink` | `#14213d` | text, hairlines at 12 to 15% of ink; logo navy |
| `--p-muted` | `#646e83` | labels, dates, meta, never body copy |
| `--p-accent` / `--p-action` | `#e25f50` | primary button, focus ring, links; logo coral `#ff6b5b` darkened for contrast on white |
| `--p-accent-ink` / `--p-action-ink` | `#111111` | label on the accent |
| `--p-inv-bg` | `#14213d` | inverse surfaces; logo navy |

The coral on the logo file stays `#ff6b5b`. Only the UI action is darkened.

Type:

- Display and text: Geist. Page titles 20px / 600. Body 14px / 400.
- Mono: Geist Mono, for ids, scores, model names, markdown source, and key prefixes.
- Load from Google Fonts with `display=swap`.

Keep Geist and Geist Mono. Ground is white with a `#f5f5f5` sidebar. Coral `#e25f50` marks the current nav item, focus, and citations. Primary buttons are ink. Never violet or lavender.

Ground `sage` and effect `grain-gradient` were dealt with the marketing hero. They stay off the signed-in app. The app ground is `--p-bg`.

## 5. Principles

1. **Search is the home view.** Sign-in lands on the search field, focused. A person can type a prompt without first choosing a space.
2. **Answer, then ranked results, then the object.** The path is prompt → sourced answer → ranked list → object. The answer quotes the original document and names the section when one exists. Browse exists for when search is the wrong tool.
3. **The work is the visual.** A result row, a markdown page, a record table, a file with extracted text. No stock photograph, no illustration of "knowledge", no empty grey panel where a result should be.
4. **Provenance is part of the object.** Actor, actor type, timestamp, and space sit on the object and on each audit row. A result a human cannot attribute is incomplete.
5. **One filled button per view.** Search the workspace on the home view. Save changes on Correct. Create key on API Keys. Everything else is a text link or a secondary button.
6. **Authorisation never leaks in the UI.** A missing object and a forbidden object share one message: this object is not available. Titles and snippets from spaces a key cannot see never appear, including in empty-state hints.
7. **The frontend never talks to Postgres.** Every list, result, and write goes to the Rust backend.

## 6. App shell

The signed-in app is a tool chrome, not a marketing page.

```
[skip to content]
+--------+------------------------------------------+
| Neocean| Search          [Search the workspace]   |
|        +------------------------------------------+
| Search |                                          |
| Browse |   main                                   |
| Space  |                                          |
|  Page  |                                          |
|   Sub  |                                          |
| Audit  |                                          |
| Admin  |                                          |
|        |                                          |
| ada    |                                          |
| Sign out |                                        |
+--------+------------------------------------------+
```

- Left rail, 240px from 1024px up, collapsible to 60px with ⌘B: logo and Neocean, a Search… ⌘K control, then Search, Browse, Audit, API Keys, and Settings. The current item has `aria-current="page"` and a coral tint fill. The foot of the rail shows the signed-in userid and **Sign out**. Settings swaps the rail to Spaces, Team, Rewrite, and Account.
- Under Browse, the rail shows the one workspace by name, then each space. A space expands to its pages and subpages. A human clicks a page to open it. Nested pages indent 16px a level. Tables stay labelled as tables in that tree. Files are not listed in the rail; they stay on the space view. When the rail is collapsed to 60px, the tree is hidden and Browse still opens it.
- An empty space shows one line in the tree: "No pages in this space." The space view is where a human creates the first page.
- No desktop top bar. The page title sits in the main column. Object actions sit above the object.
- Main: one column of work, max 1120px, 16px side padding on a phone, 32px from 1024.
- Under 1024px the rail becomes a menu button and a full-screen sheet. v1 is not a mobile app; the web UI still has to work at 390px and must not scroll sideways at 320px.
- The rail is opaque `#f5f5f5`. No blur, no floating pill.
- Nothing else is fixed. No chat bubble, no help pill, no back-to-top, no toast stack beyond one status line.

The skip link is the first tab stop. Focus rings are 2px in coral `#e25f50`, drawn at once.

## 7. Surfaces

PRD section 8 is the list. Search, browse, object view, audit, API keys, and settings are the signed-in routes.

### 7.1 Sign in

The screen is a centred form on `--p-bg`: the logo and the name Neocean, one line "Sign in to this workspace", a labelled **User id** field, a labelled **Password** field (`type="password"`), and the button **Sign in**. No marketing copy, no illustration, no "welcome back" joke, no magic-link or Google button.

Submit is Enter or **Sign in**. On failure, one line under the form: "User id or password is incorrect." The userid stays in the field. The password field clears. First invalid or empty field takes focus: empty userid, then empty password, then the failure line after a rejected submit.

There is no "create account" link. An admin creates the account. Signed-in chrome includes **Sign out**, which ends the session and returns to this screen.

### 7.2 Search (home)

The home view. This is the screen that has to feel instant.

**Prompt.** One field, full main width, 48px tall, label "Search", visible. Placeholder is not the label. A person types a natural-language prompt, not a query language. Submit is Enter, or the button **Search the workspace**.

**Filters.** Under the field, one row: space (All spaces, then each space by name) and type (All, Page, Record, File). Filters constrain the same search. They do not start a second product.

**Rewrite status.** One 13px line under the field after a search: the rewritten query the backend used. If rewrite failed, the line reads "Rewrite failed. Searched the original prompt." That is a fact, not an error banner, unless retrieval itself failed.

**Answer.** When the backend returns an answer, it sits above the ranked list. Label: "Answer". The body is the quoted text, 16px / 400. Under each quoted span, one citation line: object type, title, parent path when nested, and section or file page when the API returned one. The citation is a link. It opens the object, and the section when a heading anchor exists. A record citation opens the record. Do not paraphrase the quote in the UI. If the backend returns no answer, this block is absent and the ranked list is the result.

**Results.** A ranked list, not a card grid. Each row is a link and holds, in this order:

1. Object type, 13px label
2. Title, 16px / 500
3. Section, 13px muted, only when the hit has a heading or file page
4. Snippet, 16px / 400, two lines, query terms unmarked by a colour highlight (highlight by contrast: the title is ink, the snippet is ink)
5. Parent path when nested, space, actor, updated time, 13px muted
6. Fused score in mono, 13px, for a human who is judging rank. Agents read the score from the API; the UI shows it so a human can see the order is a ranking.

A row lifts 2px on hover only if the whole row is the link. The list does not paginate as a marketing card wall. Default page size is the API `limit`. A "Show more results" link appends the next page.

**Empty.** Before the first search: the field, the filters, and one line "Search pages, records, and files in this workspace." After a search with no hits: "No results for this prompt." plus the rewritten query. Never a stock illustration.

**Loading.** The previous answer and results stay on screen. The results region shows the word "Searching". No skeleton shimmer, no spinner that hides the field.

**Error.** One line in the results region: "Search failed. Try again." The prompt stays in the field.

### 7.3 Browse

Secondary path. The sidebar tree is the fast way to open a page a human already knows. Browse is the full space view.

1. Space list: name, object counts if the API returns them.
2. Inside a space: one mixed tree of pages and tables, plus a file list. A table nested in a page sits under that page. A page nested under a row sits under that row. Files stay a separate labelled group.
3. A table opens as records. Columns are the database properties. A row opens the record.
4. A human can create a page, create a table, or upload a file from the space view. The lead line says what the space holds and that those three actions are available.

The mixed tree is a nested list with disclosure buttons. It is not a canvas. Nested depth is shown by indent, 16px a level. A page row and a table row are both tree items; the type label distinguishes them.

### 7.4 Object view

Read a page, a record, a table, or a file.

Shared header on every object:

- Type and space
- Title as the `h1`
- Provenance: actor type, actor name or key name, updated time
- Actions: **Edit this page** / **Edit this record** / **Edit this table** / **Edit file metadata**, and **Delete this object** as a secondary button

**Page.** Rendered markdown. Headings carry anchors so a search citation can open the page at that section. The source is not shown until Correct. Links to records and files are ordinary links. Below the body: child pages as links, child tables as compact tables. A parent path sits above the title when the page is nested.

**Record.** Property list, label left, value right. Relations are links to the related record. Attachments are file links. Below the properties: child pages as links, child tables as compact tables. A parent path sits above the title.

**Table.** Title, parent path when nested, then the record table. A row opens the record.

**File.** Filename, media type, size, download of the original. If extraction succeeded, the extracted text below, in a reading column of 62 characters at most. If extraction failed, one line: "Text extraction failed. The file is stored and searchable by filename." The original stays downloadable.

Images and PDFs: show the original when the browser can, with the extracted text under it. No caption under the image. The filename is the heading, not a caption. An image has no extracted text in v1; the view is the image and the download. A CSV shows its text under the filename, and the original stays downloadable.

### 7.5 Correct

The same object, in edit.

- Page: title field and a markdown textarea. No slash menu, no block handles, no drag.
- Record: one field per property, using the native control for the type (text, number, date, checkbox, select, URL). Relation is a picker of records in the target database.
- File: filename and metadata fields. The blob is replaced by uploading a new file, not by editing bytes.

Primary button: **Save changes**. Secondary: **Discard changes**. Delete stays available and asks for a confirm on the same page, not in a modal: the button becomes "Delete this object" then "Confirm delete".

A save writes provenance for the human actor. The object view after save shows that human as the last actor.

### 7.6 Audit

A reverse-chronological list of writes. Each row: time, actor type, actor name, action (created, updated, deleted), object type, object title, space. The title is a link to the object.

Filters: space, actor type, object type. No charts. The list is the audit.

### 7.7 API Keys and Settings

API Keys is its own route. Settings is a nested rail: Spaces, Team, Rewrite, Account.

1. **API Keys.** Search, active/revoked toggle, and a table of name, prefix, access, spaces, and created time. **Create key** opens a dialog for the name, spaces, and three independent grants: Read, Write, Delete. The secret is shown once, with a copy control, then never again. The same three checkboxes stay editable on the row. **Revoke key** is a confirm on the row.
2. **Spaces.** Name, create, rename. Humans in v1 can open every space; the list is still the retrieval boundary for agent keys.
3. **Team.** Human accounts in the workspace: userid, created time. **Add member** asks for userid and initial password. **Set password** on the row asks for a new password. The password is sent to the backend and is not shown again. No invite email.
4. **Rewrite.** A labelled pair of radios: DeepInfra `Qwen/Qwen3.5-9B` (default) and Groq `openai/gpt-oss-20b`. Saving switches the active model. One line under the control: "If rewrite fails, search uses the original prompt."
5. **Account.** Signed-in userid, role, and sign out.

No billing, no org signup, no cross-tenant admin.

## 8. Type scale in the app

Marketing sizes (h1 72px) are for a later public page. The app scale:

| Role | Size / leading | Weight |
| --- | --- | --- |
| View title (`h1`) | 20 / 26 | 600 |
| Section title (`h2`) | 16 / 22 | 600 |
| Object title | 20 / 26 | 600 |
| Body, result title, field text | 14 / 21 | 400, titles 600 |
| Snippet, table cell | 14 / 21 | 400 |
| Label, meta, provenance | 13 / 18 | 500 for the label, 400 for the value |
| Mono ids, scores, model ids | 12 / 18 | 400 |

Body and snippets use ink. Secondary text is `#5b6472`. Sentence case everywhere except table column headers.

## 9. Colour, radius, buttons

- Interface 90 to 95% neutral. Coral `#e25f50` marks current nav, focus, and citations. Primary buttons are ink. The logo keeps its own coral and navy.
- Hairlines: 1px `#ededed`.
- Radius: 8px controls, 10px cards, 14px sign-in and command palette.
- Buttons: 44px tall, 14px label. Primary filled ink. Secondary: white fill, ink label, 1px hairline.
- Links: ink or coral. Result titles are the row link.

## 10. Motion

The signed-in app moves in two places only:

1. **Search home entrance, once.** The view title and the search field settle in about 400ms. Results never animate in on arrival. A search that takes time shows the "Searching" line; it does not stagger rows.
2. **Hover and press** on buttons, links, result rows, and nav items.

No dealt moment, no shader, no looping collage, no count-up, no scroll reveal, no parallax. Under `prefers-reduced-motion`, the entrance is skipped and the home view stands as written.

A later public page, if asked for, takes the dealt triptych hero, the pinned-chapters moment, and one effect. That page is not v1.

## 11. Copy

Follow the design-taste copy rules that keep a tool honest: headings name things, buttons are a verb and an object, no slop words, no invented proof, no placeholders left in the UI.

App strings, locked:

| Place | String |
| --- | --- |
| Home `h1` | Search this workspace |
| Home field label | Search |
| Home primary | Search the workspace |
| Answer label | Answer |
| Browse `h1` | Browse spaces |
| Empty space tree | No pages in this space. |
| Audit `h1` | Audit writes |
| API Keys `h1` | API Keys |
| Settings `h1` | Spaces, Team, Rewrite, or Account |
| Correct primary | Save changes |
| Delete | Delete this object |
| Confirm delete | Confirm delete |
| Key read grant | Read |
| Key write grant | Write |
| Key delete grant | Delete |
| Key create | Create key |
| Key revoke | Revoke key |
| Sign in | Sign in |
| User id field | User id |
| Password field | Password |
| Sign out | Sign out |
| Add member | Add member |
| Set password | Set password |
| Failed sign-in | User id or password is incorrect. |

Empty and error lines are in sections 7.2 and 7.4. Do not add a tagline under the product name.

A later public page, if asked for, uses an `h1` that names the category and the buyer, for example "Knowledge workspace for agent-written pages", with one hard fact from the PRD (pages, records, files, and MCP in one workspace). That line is not used inside the app.

## 12. Forms and keyboard

- Visible `<label for>` on every field. Placeholder is never the label.
- Errors after submit, under the field, naming what to type. First invalid field takes focus.
- Fields 48px, text 16px, tap targets 44px.
- Tab order is reading order. No `tabindex` above 0.
- The user id field is focused on sign-in load. The search field is focused on home load.
- `lang="en"` until a later language decision.
- Result rows, tree items, and table rows are reachable by keyboard. Enter opens the object.

## 13. States the UI must show

| State | Where | What the human sees |
| --- | --- | --- |
| Signed out | any app route | Sign-in screen |
| Sign-in failed | Sign in | "User id or password is incorrect." User id stays; password clears |
| Rewrite fallback | Search | Original prompt was searched |
| Redis absent | Search | Nothing. Search still returns. |
| Extraction failed | File | Filename search still works; original downloads |
| Deleted object | default search and browse | Absent |
| Forbidden or missing | Object | "This object is not available." |
| Key revoked | n/a to the human UI | Admin shows revoked time |
| Save failed | Correct | The draft stays; one error line names the failure |

## 14. What not to design

Out of v1, and out of this UI:

- A block editor, slash commands, or a page canvas
- Real-time cursors or collaborative carets
- Public share links, guest chrome, a docs site
- A marketing landing as part of the signed-in app
- Charts, activity heatmaps, or a "knowledge graph" view
- Per-page permission screens
- Mobile-app chrome, bottom tabs, or native sheets
- Dark mode as a v1 setting (the palette is light; inverse tokens exist for a later public page)
- Violet, shader grounds, stock photographs of people at screens

## 15. Implementation notes

- Next.js App Router under `frontend/app/`, matching the proposed layout in AGENTS.md. Confirm directory names before creating them.
- The frontend calls the Rust HTTP API. No database client in the frontend.
- Build the search home first. Browse, object view, and correct follow. Audit and admin last.
- v1 skips a local backend and deploys straight to Railway (AGENTS.md section 7). UI work talks to the Railway backend URL, or to a typed API stub that returns the search result shape in PRD section 6, including the optional answer and citations.
- Visual checks when the UI exists: 1440, 1024, 768, and 390. The search field and the primary button stay on the first screen. Result rows do not collide. Nothing scrolls sideways at 320.

## 16. Open design questions

These follow PRD section 12. They do not block this document.

1. Whether a public page is ever in scope. If it is, build it as a separate software page from the held deal in section 4, and run the design-taste finish gate on that page alone.
2. Whether humans see the fused score. This document shows it, because ranking is the product and a hidden score cannot be audited. Drop it only if a later decision says the number confuses more than it helps.
