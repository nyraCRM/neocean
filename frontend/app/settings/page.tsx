"use client";

import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { Divider } from "@astryxdesign/core/Divider";
import { Heading } from "@astryxdesign/core/Heading";
import { HStack } from "@astryxdesign/core/HStack";
import { RadioList, RadioListItem } from "@astryxdesign/core/RadioList";
import { Section } from "@astryxdesign/core/Section";
import { Switch } from "@astryxdesign/core/Switch";
import { Text } from "@astryxdesign/core/Text";
import { VStack } from "@astryxdesign/core/VStack";
import { FormEvent, useEffect, useState, useSyncExternalStore } from "react";
import { ContentSkeleton } from "@/components/ObjectChrome";
import { Shell } from "@/components/Shell";
import { api, Me } from "@/lib/api";

function railCollapsed() {
  return localStorage.getItem("neocean.rail") === "1";
}

function setRailCollapsed(next: boolean) {
  localStorage.setItem("neocean.rail", next ? "1" : "0");
  window.dispatchEvent(new Event("neocean-rail"));
}

function subscribeRail(onStoreChange: () => void) {
  window.addEventListener("neocean-rail", onStoreChange);
  window.addEventListener("storage", onStoreChange);
  return () => {
    window.removeEventListener("neocean-rail", onStoreChange);
    window.removeEventListener("storage", onStoreChange);
  };
}

export default function SettingsPage() {
  const [me, setMe] = useState<Me | null>(null);
  const [provider, setProvider] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const collapsed = useSyncExternalStore(subscribeRail, railCollapsed, () => false);

  useEffect(() => {
    api<Me>("/v1/auth/me")
      .then((user) => {
        setMe(user);
        if (user.is_admin) {
          return api<{ provider: string }>("/v1/admin/rewrite").then((d) => setProvider(d.provider));
        }
        return undefined;
      })
      .catch(() => setError("Settings could not be loaded."));
  }, []);

  async function saveRewrite(event: FormEvent) {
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
    <Shell title="Settings">
      <VStack gap={1}>
        <Heading level={1}>Settings</Heading>
        <Text color="secondary" as="p">Workspace preferences, keyboard shortcuts, and search configuration.</Text>
      </VStack>
      {error ? <Banner status="error" title={error} collapsible={false} /> : null}
      {saved ? (
        <Banner
          status="success"
          title="Settings saved."
          collapsible={false}
          isDismissable
          dismissLabel="Dismiss"
          onDismiss={() => setSaved(false)}
        />
      ) : null}

      <VStack gap={3}>
        <Heading level={2}>Interface</Heading>
        <Section variant="muted" padding={4}>
          <Switch
            label="Collapse sidebar"
            description="Keep the left navigation rail collapsed to maximize reading width."
            value={collapsed}
            onChange={setRailCollapsed}
            labelPosition="start"
            labelSpacing="spread"
            width="100%"
          />
        </Section>
      </VStack>

      <Divider />

      <VStack gap={3}>
        <Heading level={2}>Keyboard shortcuts</Heading>
        <Section variant="muted" padding={4}>
          <VStack gap={3}>
            <HStack hAlign="between" vAlign="center" width="100%">
              <Text>Open quick search</Text>
              <Text type="code" color="secondary">⌘K / Ctrl+K</Text>
            </HStack>
            <Divider />
            <HStack hAlign="between" vAlign="center" width="100%">
              <Text>Toggle sidebar</Text>
              <Text type="code" color="secondary">⌘B / Ctrl+B</Text>
            </HStack>
          </VStack>
        </Section>
      </VStack>

      {me?.is_admin ? (
        <>
          <Divider />
          <VStack gap={3}>
            <VStack gap={1}>
              <Heading level={2}>Search query rewrite</Heading>
              <Text color="secondary" type="supporting">
                The model that rewrites a search prompt before ranking. If it fails, search falls back to the original prompt against Postgres.
              </Text>
            </VStack>
            {provider === null ? (
              <ContentSkeleton rows={2} />
            ) : (
              <VStack as="form" gap={4} onSubmit={saveRewrite}>
                <RadioList label="Rewrite model" value={provider} onChange={(next) => { setProvider(next); setSaved(false); }}>
                  <RadioListItem value="deepinfra" label="DeepInfra Qwen/Qwen3.5-9B" />
                  <RadioListItem value="groq" label="Groq openai/gpt-oss-20b" />
                </RadioList>
                <HStack>
                  <Button label="Save rewrite model" variant="primary" type="submit" isLoading={saving} />
                </HStack>
              </VStack>
            )}
          </VStack>
        </>
      ) : null}
    </Shell>
  );
}
