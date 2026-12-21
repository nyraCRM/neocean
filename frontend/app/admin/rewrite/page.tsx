"use client";

import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { Heading } from "@astryxdesign/core/Heading";
import { RadioList, RadioListItem } from "@astryxdesign/core/RadioList";
import { Text } from "@astryxdesign/core/Text";
import { VStack } from "@astryxdesign/core/VStack";
import { FormEvent, useEffect, useState } from "react";
import { ContentSkeleton } from "@/components/ObjectChrome";
import { Shell } from "@/components/Shell";
import { api } from "@/lib/api";

export default function RewritePage() {
  const [provider, setProvider] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    api<{ provider: string }>("/v1/admin/rewrite")
      .then((d) => setProvider(d.provider))
      .catch(() => setError("Rewrite settings are not available."));
  }, []);

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!provider) return;
    setSaving(true);
    setError("");
    setSaved(false);
    try {
      await api("/v1/admin/rewrite", { method: "PUT", body: JSON.stringify({ provider }) });
      setSaved(true);
    } catch {
      setError("Could not save rewrite model. Try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Shell title="Rewrite">
      <VStack gap={1}>
        <Heading level={1}>Rewrite</Heading>
        <Text color="secondary" as="p">The model that rewrites a search prompt before ranking.</Text>
      </VStack>
      {error ? <Banner status="error" title={error} collapsible={false} /> : null}
      {saved ? <Banner status="success" title="Rewrite model saved." collapsible={false} isDismissable dismissLabel="Dismiss" onDismiss={() => setSaved(false)} /> : null}
      {!error && provider === null ? <ContentSkeleton rows={2} /> : null}
      {provider !== null ? (
        <VStack as="form" gap={4} onSubmit={save}>
          <RadioList label="Rewrite model" value={provider} onChange={(next) => { setProvider(next); setSaved(false); }}>
            <RadioListItem value="deepinfra" label="DeepInfra Qwen/Qwen3.5-9B" />
            <RadioListItem value="groq" label="Groq openai/gpt-oss-20b" />
          </RadioList>
          <Text color="secondary" type="supporting">
            If the active rewrite provider fails, search falls back to the original prompt against Postgres.
          </Text>
          <Button label="Save rewrite model" variant="primary" type="submit" isLoading={saving} />
        </VStack>
      ) : null}
    </Shell>
  );
}
