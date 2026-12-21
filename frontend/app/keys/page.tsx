"use client";

import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { CheckboxInput } from "@astryxdesign/core/CheckboxInput";
import { Dialog, DialogHeader } from "@astryxdesign/core/Dialog";
import { Heading } from "@astryxdesign/core/Heading";
import { HStack } from "@astryxdesign/core/HStack";
import { Icon } from "@astryxdesign/core/Icon";
import { pixel, proportional, Table } from "@astryxdesign/core/Table";
import { Text } from "@astryxdesign/core/Text";
import { TextInput } from "@astryxdesign/core/TextInput";
import { VStack } from "@astryxdesign/core/VStack";
import { FormEvent, useEffect, useMemo, useState } from "react";
import { Shell } from "@/components/Shell";
import { api, Space } from "@/lib/api";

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
  return grants.length ? grants.join(" and ") : "No grants";
}

export default function KeysPage() {
  const [spaces, setSpaces] = useState<Space[]>([]);
  const [keys, setKeys] = useState<Key[]>([]);
  const [query, setQuery] = useState("");
  const [showRevoked, setShowRevoked] = useState(false);
  const [open, setOpen] = useState(false);
  const [keyName, setKeyName] = useState("");
  const [keySpaces, setKeySpaces] = useState<string[]>([]);
  const [grants, setGrants] = useState({ can_read: true, can_write: true, can_delete: false });
  const [secret, setSecret] = useState("");
  const [revokeId, setRevokeId] = useState("");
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
    const q = query.trim().toLowerCase();
    return keys.filter((key) => {
      if (!showRevoked && key.revoked_at) return false;
      if (showRevoked && !key.revoked_at) return false;
      if (!q) return true;
      return key.name.toLowerCase().includes(q) || key.prefix.toLowerCase().includes(q);
    });
  }, [keys, query, showRevoked]);

  const revokedCount = keys.filter((key) => key.revoked_at).length;

  async function createKey(event: FormEvent) {
    event.preventDefault();
    const created = await api<{ secret: string }>("/v1/admin/keys", {
      method: "POST",
      body: JSON.stringify({ name: keyName, space_ids: keySpaces, ...grants }),
    });
    setSecret(created.secret);
    setKeyName("");
    setOpen(false);
    await reload();
  }

  return (
    <Shell
      title="API Keys"
      action={<Button label="Create key" variant="primary" onClick={() => { setKeySpaces(spaces.map((s) => s.id)); setOpen(true); }} />}
    >
      <VStack gap={2}>
        <Heading level={1}>API Keys</Heading>
        <Text color="secondary" as="p">Create keys that let agents use MCP and the API.</Text>
      </VStack>
      {error ? <Text as="p">{error}</Text> : null}
      {secret ? (
        <Banner
          status="success"
          title="Copy this secret now. It is not shown again."
          description={<Text type="code">{secret}</Text>}
          collapsible={false}
          endContent={
            <Button
              label="Copy secret"
              variant="secondary"
              icon={<Icon icon="copy" />}
              onClick={() => navigator.clipboard.writeText(secret)}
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
            renderCell: (key) => key.revoked_at ? accessLabel(key) : (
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
            renderCell: (key) => key.space_ids.length === spaces.length ? "All spaces" : `${key.space_ids.length} spaces`,
          },
          { key: "created_at", header: "Created", width: pixel(120), renderCell: (key) => new Date(key.created_at).toLocaleDateString() },
          {
            key: "id",
            header: "",
            width: pixel(160),
            align: "end",
            renderCell: (key) => !key.revoked_at ? (
              <Button
                label={revokeId === key.id ? "Confirm revoke" : "Revoke key"}
                variant="secondary"
                onClick={async () => {
                  if (revokeId !== key.id) {
                    setRevokeId(key.id);
                    return;
                  }
                  await api(`/v1/admin/keys/${key.id}/revoke`, { method: "POST" });
                  setRevokeId("");
                  await reload();
                }}
              />
            ) : <Text color="secondary">Revoked</Text>,
          },
        ]}
      />
      <HStack gap={2}>
        <Text color="secondary">{visible.length} {showRevoked ? "revoked" : "active"}</Text>
        {revokedCount && !showRevoked ? (
          <Button label={`View revoked (${revokedCount})`} variant="ghost" onClick={() => setShowRevoked(true)} />
        ) : null}
        {showRevoked ? (
          <Button label="View active keys" variant="ghost" onClick={() => setShowRevoked(false)} />
        ) : null}
      </HStack>
      <Dialog isOpen={open} onOpenChange={setOpen} purpose="form">
        <DialogHeader title="Create API key" subtitle="Choose where this key works and what it can do." onOpenChange={setOpen} />
        <VStack as="form" gap={3} padding={4} onSubmit={createKey}>
          <TextInput label="Key name" value={keyName} onChange={setKeyName} isRequired />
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
            <Button label="Cancel" variant="secondary" onClick={() => setOpen(false)} />
            <Button label="Create key" variant="primary" type="submit" />
          </HStack>
        </VStack>
      </Dialog>
    </Shell>
  );
}
