"use client";

import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { CheckboxInput } from "@astryxdesign/core/CheckboxInput";
import { CodeBlock } from "@astryxdesign/core/CodeBlock";
import { Dialog, DialogHeader } from "@astryxdesign/core/Dialog";
import { EmptyState } from "@astryxdesign/core/EmptyState";
import { Heading } from "@astryxdesign/core/Heading";
import { HStack } from "@astryxdesign/core/HStack";
import { Icon } from "@astryxdesign/core/Icon";
import { Section } from "@astryxdesign/core/Section";
import { pixel, proportional, Table } from "@astryxdesign/core/Table";
import { Text } from "@astryxdesign/core/Text";
import { TextInput } from "@astryxdesign/core/TextInput";
import { VStack } from "@astryxdesign/core/VStack";
import { FormEvent, useEffect, useMemo, useState } from "react";
import { KeyIcon, PlusIcon } from "@/components/Icons";
import { ContentSkeleton } from "@/components/ObjectChrome";
import { Shell } from "@/components/Shell";
import { api, mcpUrl, Space } from "@/lib/api";

type Key = {
  id: string;
  name: string;
  prefix: string;
  can_read: boolean;
  can_write: boolean;
  can_delete: boolean;
  space_ids: string[];
  created_at: string;
  revoked_at: string | null;
};
type KeyRow = Key & Record<string, unknown>;

function accessLabel(key: Key) {
  const grants = [key.can_read ? "Read" : null, key.can_write ? "Write" : null, key.can_delete ? "Delete" : null].filter(Boolean);
  return grants.length ? grants.join(", ") : "No grants";
}

export default function KeysPage() {
  const [spaces, setSpaces] = useState<Space[]>([]);
  const [keys, setKeys] = useState<Key[] | null>(null);
  const [query, setQuery] = useState("");
  const [showRevoked, setShowRevoked] = useState(false);
  const [open, setOpen] = useState(false);
  const [keyName, setKeyName] = useState("");
  const [keySpaces, setKeySpaces] = useState<string[]>([]);
  const [grants, setGrants] = useState({ can_read: true, can_write: true, can_delete: false });
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState("");
  const [secret, setSecret] = useState("");
  const [copied, setCopied] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [revokeId, setRevokeId] = useState("");
  const [revoking, setRevoking] = useState(false);
  const [error, setError] = useState("");

  async function reload() {
    const [s, k] = await Promise.all([
      api<{ spaces: Space[] }>("/v1/spaces"),
      api<{ keys: Key[] }>("/v1/admin/keys"),
    ]);
    setSpaces(s.spaces);
    setKeys(k.keys);
  }

  useEffect(() => {
    Promise.all([
      api<{ spaces: Space[] }>("/v1/spaces"),
      api<{ keys: Key[] }>("/v1/admin/keys"),
    ]).then(([s, k]) => {
      setSpaces(s.spaces);
      setKeys(k.keys);
    }).catch(() => setError("API keys are not available."));
  }, []);

  const visible = useMemo(() => {
    if (!keys) return [];
    const q = query.trim().toLowerCase();
    return keys.filter((key) => {
      if (!showRevoked && key.revoked_at) return false;
      if (showRevoked && !key.revoked_at) return false;
      if (!q) return true;
      return key.name.toLowerCase().includes(q) || key.prefix.toLowerCase().includes(q);
    });
  }, [keys, query, showRevoked]);

  const revokedCount = (keys || []).filter((key) => key.revoked_at).length;

  async function createKey(event: FormEvent) {
    event.preventDefault();
    if (!keyName.trim()) {
      setCreateError("Enter a key name.");
      return;
    }
    setCreating(true);
    setCreateError("");
    try {
      const created = await api<{ secret: string }>("/v1/admin/keys", {
        method: "POST",
        body: JSON.stringify({ name: keyName.trim(), space_ids: keySpaces, ...grants }),
      });
      setSecret(created.secret);
      setCopied(false);
      setKeyName("");
      setOpen(false);
      await reload();
    } catch {
      setCreateError("Could not create API key. Try again.");
    } finally {
      setCreating(false);
    }
  }

  return (
    <Shell
      title="API Keys"
      action={
        <Button
          label="Create key"
          variant="primary"
          icon={<Icon icon={PlusIcon} />}
          onClick={() => {
            setKeySpaces(spaces.map((s) => s.id));
            setCreateError("");
            setOpen(true);
          }}
        />
      }
    >
      <VStack gap={1}>
        <Heading level={1}>API Keys</Heading>
        <Text color="secondary" as="p">Create keys that let agents use MCP and the API.</Text>
      </VStack>
      <Section variant="muted" padding={4}>
        <VStack gap={3}>
          <VStack gap={0.5}>
            <Heading level={2}>MCP Server</Heading>
            <Text color="secondary" type="supporting">
              Connect AI agents over HTTP MCP using any active key below as a Bearer token.
            </Text>
          </VStack>
          <HStack gap={2} vAlign="center" wrap="wrap">
            <Text type="supporting" color="secondary">URL:</Text>
            <Text type="code">{mcpUrl()}</Text>
            <Button
              label={copiedUrl ? "Copied" : "Copy URL"}
              variant="secondary"
              size="sm"
              icon={<Icon icon={copiedUrl ? "check" : "copy"} />}
              onClick={async () => {
                await navigator.clipboard.writeText(mcpUrl());
                setCopiedUrl(true);
                window.setTimeout(() => setCopiedUrl(false), 2000);
              }}
            />
          </HStack>
          <CodeBlock
            title="mcp.json"
            language="json"
            code={JSON.stringify(
              {
                mcpServers: {
                  neocean: {
                    url: mcpUrl(),
                    headers: {
                      Authorization: `Bearer ${secret || "YOUR_API_KEY"}`,
                    },
                  },
                },
              },
              null,
              2,
            )}
            width="100%"
            size="sm"
            hasCopyButton
          />
        </VStack>
      </Section>
      {error ? <Banner status="error" title={error} collapsible={false} /> : null}
      {secret ? (
        <Banner
          status="success"
          title="Copy this secret now. It is not shown again."
          description={<Text type="code">{secret}</Text>}
          collapsible={false}
          isDismissable
          dismissLabel="Dismiss secret"
          onDismiss={() => setSecret("")}
          endContent={
            <Button
              label={copied ? "Copied" : "Copy secret"}
              variant="secondary"
              icon={<Icon icon={copied ? "check" : "copy"} />}
              onClick={async () => {
                await navigator.clipboard.writeText(secret);
                setCopied(true);
                window.setTimeout(() => setCopied(false), 2000);
              }}
            />
          }
        />
      ) : null}
      <TextInput
        label="Search keys"
        type="search"
        value={query}
        onChange={setQuery}
        placeholder="Search keys…"
        isLabelHidden
      />
      {!error && keys === null ? <ContentSkeleton rows={4} /> : null}
      {!error && keys !== null && visible.length === 0 ? (
        <EmptyState
          icon={<Icon icon={KeyIcon} size="lg" color="secondary" />}
          title={showRevoked ? "No revoked keys" : query.trim() ? "No matching keys" : "No active API keys"}
          description={showRevoked ? "Revoked keys will appear here." : "Create an API key to connect an MCP agent to this workspace."}
          headingLevel={2}
        />
      ) : null}
      {!error && keys !== null && visible.length > 0 ? (
        <Table
          data={visible as KeyRow[]}
          idKey="id"
          hasHover
          columns={[
            {
              key: "name",
              header: "API key",
              width: proportional(2),
              renderCell: (key) => (
                <VStack gap={0}>
                  <Text weight="semibold">{key.name}</Text>
                  <Text type="code" color="secondary">{key.prefix}</Text>
                </VStack>
              ),
            },
            {
              key: "can_read",
              header: "Access",
              width: pixel(260),
              renderCell: (key) => key.revoked_at ? (
                <Text color="secondary">{accessLabel(key)}</Text>
              ) : (
                <HStack gap={2} wrap="wrap">
                  {(["can_read", "can_write", "can_delete"] as const).map((grant) => (
                    <CheckboxInput
                      key={grant}
                      label={grant === "can_read" ? "Read" : grant === "can_write" ? "Write" : "Delete"}
                      value={key[grant]}
                      onChange={async (checked) => {
                        await api(`/v1/admin/keys/${key.id}`, { method: "PATCH", body: JSON.stringify({ [grant]: checked }) });
                        await reload();
                      }}
                    />
                  ))}
                </HStack>
              ),
            },
            {
              key: "space_ids",
              header: "Spaces",
              width: pixel(110),
              renderCell: (key) => key.space_ids.length === spaces.length ? "All spaces" : `${key.space_ids.length} ${key.space_ids.length === 1 ? "space" : "spaces"}`,
            },
            {
              key: "created_at",
              header: "Created",
              width: pixel(120),
              renderCell: (key) => <Text type="supporting" color="secondary">{new Date(key.created_at).toLocaleDateString()}</Text>,
            },
            {
              key: "id",
              header: "",
              width: pixel(210),
              align: "end",
              renderCell: (key) => !key.revoked_at ? (
                <HStack gap={2} hAlign="end" vAlign="center">
                  {revokeId === key.id ? (
                    <Button label="Cancel" variant="ghost" size="sm" isDisabled={revoking} onClick={() => setRevokeId("")} />
                  ) : null}
                  <Button
                    label={revokeId === key.id ? "Confirm revoke" : "Revoke key"}
                    variant={revokeId === key.id ? "destructive" : "secondary"}
                    isLoading={revoking && revokeId === key.id}
                    onClick={async () => {
                      if (revokeId !== key.id) {
                        setRevokeId(key.id);
                        return;
                      }
                      setRevoking(true);
                      try {
                        await api(`/v1/admin/keys/${key.id}/revoke`, { method: "POST" });
                        setRevokeId("");
                        await reload();
                      } finally {
                        setRevoking(false);
                      }
                    }}
                  />
                </HStack>
              ) : <Text color="secondary">Revoked</Text>,
            },
          ]}
        />
      ) : null}
      <HStack gap={2} vAlign="center">
        <Text color="secondary" type="supporting">{visible.length} {showRevoked ? "revoked" : "active"}</Text>
        {revokedCount > 0 && !showRevoked ? (
          <Button label={`View revoked (${revokedCount})`} variant="ghost" size="sm" onClick={() => setShowRevoked(true)} />
        ) : null}
        {showRevoked ? (
          <Button label="View active keys" variant="ghost" size="sm" onClick={() => setShowRevoked(false)} />
        ) : null}
      </HStack>
      <Dialog isOpen={open} onOpenChange={setOpen} purpose="form">
        <DialogHeader title="Create API key" subtitle="Choose where this key works and what it can do." onOpenChange={setOpen} />
        <VStack as="form" gap={3} padding={4} onSubmit={createKey}>
          {createError ? <Banner status="error" title={createError} collapsible={false} /> : null}
          <TextInput label="Key name" value={keyName} onChange={setKeyName} hasAutoFocus isRequired />
          <VStack gap={2}>
            <Text weight="medium">Spaces</Text>
            {spaces.map((space) => (
              <CheckboxInput
                key={space.id}
                label={space.name || "Untitled space"}
                value={keySpaces.includes(space.id)}
                onChange={(checked) => setKeySpaces(checked ? [...keySpaces, space.id] : keySpaces.filter((id) => id !== space.id))}
              />
            ))}
          </VStack>
          <VStack gap={2}>
            <Text weight="medium">Grants</Text>
            <CheckboxInput label="Read" value={grants.can_read} onChange={(checked) => setGrants({ ...grants, can_read: checked })} />
            <CheckboxInput label="Write" value={grants.can_write} onChange={(checked) => setGrants({ ...grants, can_write: checked })} />
            <CheckboxInput label="Delete" value={grants.can_delete} onChange={(checked) => setGrants({ ...grants, can_delete: checked })} />
          </VStack>
          <HStack gap={2} hAlign="end">
            <Button label="Cancel" variant="secondary" isDisabled={creating} onClick={() => setOpen(false)} />
            <Button label="Create key" variant="primary" type="submit" isLoading={creating} />
          </HStack>
        </VStack>
      </Dialog>
    </Shell>
  );
}
