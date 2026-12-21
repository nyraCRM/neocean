"use client";

import { Button } from "@astryxdesign/core/Button";
import { EmptyState } from "@astryxdesign/core/EmptyState";
import { Heading } from "@astryxdesign/core/Heading";
import { HStack } from "@astryxdesign/core/HStack";
import { Link } from "@astryxdesign/core/Link";
import { List, ListItem } from "@astryxdesign/core/List";
import { Selector } from "@astryxdesign/core/Selector";
import { Text } from "@astryxdesign/core/Text";
import { TextInput } from "@astryxdesign/core/TextInput";
import { VStack } from "@astryxdesign/core/VStack";
import { useSearchParams } from "next/navigation";
import { FormEvent, Suspense, useEffect, useState } from "react";
import { Shell } from "@/components/Shell";
import { api, Hit, objectHref, SearchResponse, Space } from "@/lib/api";

export default function SearchPage() {
  return (
    <Suspense fallback={<Shell title="Search"><Text color="secondary" as="p">Loading</Text></Shell>}>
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
  const [spaceId, setSpaceId] = useState("all");
  const [type, setType] = useState("all");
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
      if (spaceId !== "all") body.space_id = spaceId;
      if (type !== "all") body.types = [type];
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
      <VStack gap={2}>
        <Heading level={1}>Search</Heading>
        <Text color="secondary" as="p">Search pages, records, and files in this workspace.</Text>
      </VStack>
      <VStack as="form" id="search-form" gap={3} onSubmit={onSubmit}>
        <HStack gap={3} vAlign="end" width="100%">
          <VStack width="100%" style={{ flex: 1, minWidth: 0 }}>
            <TextInput
              label="Search"
              type="search"
              htmlName="q"
              hasAutoFocus
              value={prompt}
              onChange={setPrompt}
              width="100%"
            />
          </VStack>
          <Button label="Search the workspace" variant="primary" type="submit" />
        </HStack>
      </VStack>
      {result ? (
        <Text color="secondary" as="p">
          {result.rewrite_failed
            ? "Rewrite failed. Searched the original prompt."
            : <>Rewritten query: <Text type="code">{result.rewritten_query}</Text></>}
        </Text>
      ) : null}
      <HStack gap={3} wrap="wrap">
        <Selector
          label="Space"
          value={spaceId}
          onChange={setSpaceId}
          options={[{ value: "all", label: "All spaces" }, ...spaces.map((s) => ({ value: s.id, label: s.name }))]}
        />
        <Selector
          label="Type"
          value={type}
          onChange={setType}
          options={[
            { value: "all", label: "All" },
            { value: "page", label: "Page" },
            { value: "record", label: "Record" },
            { value: "file", label: "File" },
          ]}
        />
      </HStack>
      {status ? <Text as="p">{status}</Text> : null}
      {result?.answer ? (
        <VStack gap={3}>
          <Heading level={2}>Answer</Heading>
          {result.answer.spans.map((span, i) => (
            <VStack key={i} gap={1}>
              <Text as="p">{span.text}</Text>
              <Link href={objectHref(span.citation.object_type, span.citation.id, span.citation.heading_anchor)}>
                {label(span.citation.object_type)} · {span.citation.title}
                {span.citation.parent_path.length ? ` · ${span.citation.parent_path.join(" / ")}` : ""}
                {span.citation.section ? ` · ${span.citation.section}` : ""}
                {span.citation.file_page ? ` · page ${span.citation.file_page}` : ""}
              </Link>
            </VStack>
          ))}
        </VStack>
      ) : null}
      {searched && result && result.hits.length === 0 ? (
        <EmptyState title="No results for this prompt." headingLevel={2} />
      ) : null}
      {result && result.hits.length > 0 ? (
        <List hasDividers>
          {result.hits.map((hit) => <ResultRow key={hit.id} hit={hit} />)}
        </List>
      ) : null}
    </Shell>
  );
}

function ResultRow({ hit }: { hit: Hit }) {
  return (
    <ListItem
      href={objectHref(hit.object_type, hit.id, hit.heading_anchor)}
      label={hit.title}
      description={
        <VStack gap={1}>
          <Text type="supporting">{label(hit.object_type)}{hit.section || hit.file_page ? ` · ${hit.section || `Page ${hit.file_page}`}` : ""}</Text>
          <Text as="p">{hit.snippet}</Text>
          <Text type="supporting">
            {hit.parent_path.length ? `${hit.parent_path.join(" / ")} · ` : ""}
            {hit.space_name} · {hit.actor_type} {hit.actor_name} · {new Date(hit.updated_at).toLocaleString()}
          </Text>
        </VStack>
      }
      endContent={<Text type="code">{hit.score.toFixed(3)}</Text>}
    />
  );
}

function label(type: string) {
  return type.charAt(0).toUpperCase() + type.slice(1);
}
