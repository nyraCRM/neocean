"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { FormEvent, Suspense, useEffect, useState } from "react";
import { Shell } from "@/components/Shell";
import { api, Hit, objectHref, SearchResponse, Space } from "@/lib/api";

export default function SearchPage() {
  return (
    <Suspense fallback={<Shell title="Search"><p className="muted">Loading</p></Shell>}>
      <SearchFromQuery />
    </Suspense>
  );
}

function SearchFromQuery() {
  const params = useSearchParams();
  return <SearchView key={params.get("q") || ""} initial={params.get("q") || ""} />;
}

function SearchView({ initial }: { initial: string }) {
  const [prompt, setPrompt] = useState(initial);
  const [spaces, setSpaces] = useState<Space[]>([]);
  const [spaceId, setSpaceId] = useState("");
  const [type, setType] = useState("");
  const [result, setResult] = useState<SearchResponse | null>(null);
  const [status, setStatus] = useState("");
  const [searched, setSearched] = useState(false);

  useEffect(() => {
    api<{ spaces: Space[] }>("/v1/spaces").then((d) => setSpaces(d.spaces)).catch(() => undefined);
  }, []);

  async function runSearch(nextPrompt: string) {
    if (!nextPrompt.trim()) return;
    setStatus("Searching");
    try {
      const body: Record<string, unknown> = { prompt: nextPrompt.trim() };
      if (spaceId) body.space_id = spaceId;
      if (type) body.types = [type];
      const data = await api<SearchResponse>("/v1/search", { method: "POST", body: JSON.stringify(body) });
      setResult(data);
      setSearched(true);
      setStatus("");
    } catch {
      setStatus("Search failed. Try again.");
    }
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    await runSearch(prompt);
  }

  useEffect(() => {
    if (!initial.trim()) return;
    let cancelled = false;
    api<SearchResponse>("/v1/search", { method: "POST", body: JSON.stringify({ prompt: initial.trim() }) })
      .then((data) => {
        if (cancelled) return;
        setResult(data);
        setSearched(true);
      })
      .catch(() => {
        if (!cancelled) setStatus("Search failed. Try again.");
      });
    return () => {
      cancelled = true;
    };
  }, [initial]);

  return (
    <Shell title="Search">
      <div className="page-head">
        <h1 className="view-title">Search</h1>
        <p className="page-lead">Search pages, records, and files in this workspace.</p>
      </div>
      <form id="search-form" className="panel search-panel" onSubmit={onSubmit}>
        <div className="search-row">
          <div className="grow">
            <label className="field-label" htmlFor="q">Search</label>
            <input
              className="search"
              id="q"
              name="q"
              type="search"
              autoFocus
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
            />
          </div>
          <button className="btn" type="submit">Search the workspace</button>
        </div>
      </form>
      {result ? (
        <p className="rewrite" aria-live="polite">
          {result.rewrite_failed
            ? "Rewrite failed. Searched the original prompt."
            : <>Rewritten query: <code>{result.rewritten_query}</code></>}
        </p>
      ) : null}
      <div className="filters">
        <label className="field-label" htmlFor="space">Space</label>
        <select id="space" value={spaceId} onChange={(e) => setSpaceId(e.target.value)}>
          <option value="">All spaces</option>
          {spaces.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
        <label className="field-label" htmlFor="type">Type</label>
        <select id="type" value={type} onChange={(e) => setType(e.target.value)}>
          <option value="">All</option>
          <option value="page">Page</option>
          <option value="record">Record</option>
          <option value="file">File</option>
        </select>
      </div>
      {status ? <p role="status" aria-live="polite">{status}</p> : null}
      {result?.answer ? (
        <section className="answer" aria-labelledby="answer-label">
          <h2 id="answer-label">Answer</h2>
          {result.answer.spans.map((span, i) => (
            <div key={i}>
              <p>{span.text}</p>
              <Link className="cite" href={objectHref(span.citation.object_type, span.citation.id, span.citation.heading_anchor)}>
                {label(span.citation.object_type)} · {span.citation.title}
                {span.citation.parent_path.length ? ` · ${span.citation.parent_path.join(" / ")}` : ""}
                {span.citation.section ? ` · ${span.citation.section}` : ""}
                {span.citation.file_page ? ` · page ${span.citation.file_page}` : ""}
              </Link>
            </div>
          ))}
        </section>
      ) : null}
      {searched && result && result.hits.length === 0 ? <p>No results for this prompt.</p> : null}
      {result && result.hits.length > 0 ? (
        <ol className="results table-card">
          {result.hits.map((hit) => <ResultRow key={hit.id} hit={hit} />)}
        </ol>
      ) : null}
    </Shell>
  );
}

function ResultRow({ hit }: { hit: Hit }) {
  return (
    <li>
      <Link href={objectHref(hit.object_type, hit.id, hit.heading_anchor)}>
        <span className="type">{label(hit.object_type)}</span>
        <span className="title">{hit.title}</span>
        <span className="score">{hit.score.toFixed(3)}</span>
        {hit.section || hit.file_page ? (
          <span className="section">{hit.section || `Page ${hit.file_page}`}</span>
        ) : null}
        <span className="snippet">{hit.snippet}</span>
        <span className="meta">
          {hit.parent_path.length ? `${hit.parent_path.join(" / ")} · ` : ""}
          {hit.space_name} · {hit.actor_type} {hit.actor_name} · {new Date(hit.updated_at).toLocaleString()}
        </span>
      </Link>
    </li>
  );
}

function label(type: string) {
  return type.charAt(0).toUpperCase() + type.slice(1);
}
