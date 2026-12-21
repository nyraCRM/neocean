"use client";

import { Button } from "@astryxdesign/core/Button";
import { Heading } from "@astryxdesign/core/Heading";
import { RadioList, RadioListItem } from "@astryxdesign/core/RadioList";
import { Text } from "@astryxdesign/core/Text";
import { VStack } from "@astryxdesign/core/VStack";
import { FormEvent, useEffect, useState } from "react";
import { Shell } from "@/components/Shell";
import { api } from "@/lib/api";

export default function RewritePage() {
  const [provider, setProvider] = useState("deepinfra");
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");

  useEffect(() => {
    api<{ provider: string }>("/v1/admin/rewrite")
      .then((d) => setProvider(d.provider))
      .catch(() => setError("Rewrite settings are not available."));
  }, []);

  async function save(event: FormEvent) {
    event.preventDefault();
    await api("/v1/admin/rewrite", { method: "PUT", body: JSON.stringify({ provider }) });
    setSaved("Rewrite model saved.");
  }

  return (
    <Shell title="Rewrite">
      <VStack gap={2}>
        <Heading level={1}>Rewrite</Heading>
        <Text color="secondary" as="p">The model that rewrites a search prompt before ranking.</Text>
      </VStack>
      {error ? <Text as="p">{error}</Text> : null}
      <VStack as="form" gap={3} maxWidth={640} onSubmit={save}>
        <RadioList label="Rewrite model" value={provider} onChange={setProvider}>
          <RadioListItem value="deepinfra" label="DeepInfra Qwen/Qwen3.5-9B" />
          <RadioListItem value="groq" label="Groq openai/gpt-oss-20b" />
        </RadioList>
        <Text color="secondary" as="p">If rewrite fails, search uses the original prompt.</Text>
        <Button label="Save rewrite model" variant="primary" type="submit" />
        {saved ? <Text color="secondary" as="p">{saved}</Text> : null}
      </VStack>
    </Shell>
  );
}
