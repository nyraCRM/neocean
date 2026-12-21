# Product

## Register

product

## Users

Humans in one signed-in workspace. They search, browse, read, correct, and audit what agents wrote. They sign in with a userid and password. Agents do not use this UI; they read and write through MCP, with per-key grants for read (including search), write, and delete.

Humans arrive to find a document quickly, check a sourced answer, open the cited page or section, and fix a bad write when needed.

## Product Purpose

Neocean is a search-first knowledge workspace. Agents create and update pages, records, and files through MCP. Humans use a lightweight Notion-like shell to retrieve those documents faster and more accurately.

Success is retrieval: a natural-language prompt returns the right object, a sourced answer when the prompt is a question, and a path to the original document and section. The first UI iteration stays lightweight. Ranking and MCP do the heavy work.

## Brand Personality

Technical-dry: exact, not cold; sure, not loud. The product is the subject. House words: workspace, space, page, record, file, agent key, provenance.

## Anti-references

- Notion as a writing canvas: block editor, slash commands, drag handles
- Marketing landing pages inside the signed-in app
- Decorative dashboards, charts, or a knowledge-graph view
- A search UI that hides the source document behind an unsourced answer

## Design Principles

- Retrieval first. Search and sourced answers beat authoring chrome.
- Familiar shell, thin surface. Borrow Notion’s sidebar, mixed page-and-table tree, and reading layout. Do not borrow the editor. Tables can live inside pages; pages can live under rows.
- MCP does the work. The UI finds, reads, corrects, and administers. It does not become the main writer.
- Every answer cites the original document, and the section when one exists.
- Authorization never leaks. Missing and forbidden objects share one unavailable state.

## Accessibility & Inclusion

WCAG AA. Visible labels, 44px tap targets, keyboard access to search results and the mixed page-and-table tree, visible focus, and a reduced-motion rest state.
