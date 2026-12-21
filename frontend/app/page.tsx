"use client";

import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { EmptyState } from "@astryxdesign/core/EmptyState";
import { Heading } from "@astryxdesign/core/Heading";
import { HStack } from "@astryxdesign/core/HStack";
import { Icon } from "@astryxdesign/core/Icon";
import { Link } from "@astryxdesign/core/Link";
import { List, ListItem } from "@astryxdesign/core/List";
import { Section } from "@astryxdesign/core/Section";
import { Selector } from "@astryxdesign/core/Selector";
import { Skeleton } from "@astryxdesign/core/Skeleton";
import { Text } from "@astryxdesign/core/Text";
import { TextInput } from "@astryxdesign/core/TextInput";
import { VStack } from "@astryxdesign/core/VStack";
import { useSearchParams } from "next/navigation";
import { FormEvent, Suspense, useEffect, useState } from "react";
import { ObjectIcon } from "@/components/Icons";
import { ContentSkeleton } from "@/components/ObjectChrome";
import { Shell } from "@/components/Shell";
import { api, Hit, objectHref, SearchResponse, Space } from "@/lib/api";

export default function SearchPage() {
  return (
    <Suspense fallback={<Shell title="Search"><ContentSkeleton rows={4} /></Shell>}>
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
  const [searching, setSearching] = useState(Boolean(initial.trim()));
  const [error, setError] = useState("");
  const [searched, setSearched] = useState(false);

  useEffect(() => {
    api<{ spaces: Space[] }>("/v1/spaces").then((d) => setSpaces(d.spaces)).catch(() => undefined);
  }, []);

  async function runSearch(nextPrompt: string) {
    if (!nextPrompt.trim()) return;
    setSearching(true);
    setError("");
    try {
      const body: Record<string, unknown> = { prompt: nextPrompt.trim() };
      if (spaceId !== "all") body.space_id = spaceId;
      if (type !== "all") body.types = [type];
      const data = await api<SearchResponse>("/v1/search", { method: "POST", body: JSON.stringify(body) });
      setResult(data);
      setSearched(true);
    } catch {
      setError("Search failed. Try again.");
    } finally {
      setSearching(false);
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
        if (!cancelled) setError("Search failed. Try again.");
      })
      .finally(() => {
        if (!cancelled) setSearching(false);
      });
    return () => {
      cancelled = true;
    };
  }, [initial]);

  return (
    <Shell title="Search">
      <VStack gap={1}>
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
              placeholder="Ask a question or search by keyword"
              hasAutoFocus
              value={prompt}
              onChange={setPrompt}
              width="100%"
            />
          </VStack>
          <Button
            label="Search the workspace"
            variant="primary"
            type="submit"
            icon={<Icon icon="search" />}
            isLoading={searching}
          />
        </HStack>
        <HStack gap={3} wrap="wrap">
          <Selector
            label="Space"
            value={spaceId}
            onChange={setSpaceId}
            options={[{ value: "all", label: "All spaces" }, ...spaces.map((s) => ({ value: s.id, label: s.name || "Untitled space" }))]}
          />
          <Selector
            label="Type"
            value={type}
            onChange={setType}
            options={[
              { value: "all", label: "All types" },
              { value: "page", label: "Pages" },
              { value: "record", label: "Records" },
              { value: "file", label: "Files" },
            ]}
          />
        </HStack>
      </VStack>
      {error ? <Banner status="error" title={error} collapsible={false} /> : null}
      {result?.rewrite_failed ? (
        <Banner
          status="warning"
          title="Query rewrite unavailable"
          description="Searched using your original prompt."
          collapsible={false}
        />
      ) : result ? (
        <Text color="secondary" type="supporting">
          Rewritten query: <Text type="code">{result.rewritten_query}</Text>
        </Text>
      ) : null}
      {searching ? (
        <VStack gap={3}>
          <Skeleton width="100%" height={72} index={0} />
          <Skeleton width="100%" height={72} index={1} />
          <Skeleton width="100%" height={72} index={2} />
        </VStack>
      ) : null}
      {!searching && result?.answer ? (
        <Section variant="muted" padding={4}>
          <VStack gap={3}>
            <Heading level={2}>Answer</Heading>
            {result.answer.spans.map((span, i) => (
              <VStack key={i} gap={1}>
                <Text as="p">{span.text}</Text>
                <HStack gap={1.5} vAlign="center" wrap="wrap">
                  <ObjectIcon type={span.citation.object_type} size="xsm" color="secondary" />
                  <Link href={objectHref(span.citation.object_type, span.citation.id, span.citation.heading_anchor)}>
                    {span.citation.title}
                    {span.citation.parent_path.length ? ` · ${span.citation.parent_path.join(" / ")}` : ""}
                    {span.citation.section ? ` · ${span.citation.section}` : ""}
                    {span.citation.file_page ? ` · page ${span.citation.file_page}` : ""}
                  </Link>
                </HStack>
              </VStack>
            ))}
          </VStack>
        </Section>
      ) : null}
      {!searching && searched && result && result.hits.length === 0 ? (
        <EmptyState
          icon={<Icon icon="search" size="lg" color="secondary" />}
          title="No results for this prompt"
          description="Try broader terms or switch the Space or Type filter."
          headingLevel={2}
        />
      ) : null}
      {!searching && result && result.hits.length > 0 ? (
        <VStack gap={2}>
          <Text color="secondary" type="supporting">
            {result.hits.length} {result.hits.length === 1 ? "result" : "results"}
          </Text>
          <List hasDividers>
            {result.hits.map((hit) => <ResultRow key={hit.id} hit={hit} />)}
          </List>
        </VStack>
      ) : null}
    </Shell>
  );
}

function ResultRow({ hit }: { hit: Hit }) {
  return (
    <ListItem
      href={objectHref(hit.object_type, hit.id, hit.heading_anchor)}
      align="start"
      startContent={<ObjectIcon type={hit.object_type} size="sm" color="secondary" />}
      label={hit.title}
      description={
        <VStack gap={1}>
          <Text type="supporting" color="secondary">
            {label(hit.object_type)}
            {hit.section || hit.file_page ? ` · ${hit.section || `Page ${hit.file_page}`}` : ""}
          </Text>
          <Text as="p">{hit.snippet}</Text>
          <Text type="supporting" color="secondary">
            {hit.parent_path.length ? `${hit.parent_path.join(" / ")} · ` : ""}
            {hit.space_name} · {hit.actor_type} {hit.actor_name} · {new Date(hit.updated_at).toLocaleString()}
          </Text>
        </VStack>
      }
      endContent={
        <HStack gap={2} vAlign="center">
          <Text type="code" color="secondary">{hit.score.toFixed(3)}</Text>
          <Icon icon="chevronRight" size="sm" color="secondary" />
        </HStack>
      }
    />
  );
}

function label(type: string) {
  return type.charAt(0).toUpperCase() + type.slice(1);
}
