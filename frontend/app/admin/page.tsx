"use client";

import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { Dialog, DialogHeader } from "@astryxdesign/core/Dialog";
import { EmptyState } from "@astryxdesign/core/EmptyState";
import { Heading } from "@astryxdesign/core/Heading";
import { HStack } from "@astryxdesign/core/HStack";
import { Icon } from "@astryxdesign/core/Icon";
import { pixel, proportional, Table } from "@astryxdesign/core/Table";
import { Text } from "@astryxdesign/core/Text";
import { TextInput } from "@astryxdesign/core/TextInput";
import { VStack } from "@astryxdesign/core/VStack";
import { FormEvent, useEffect, useState } from "react";
import { FolderIcon, PlusIcon } from "@/components/Icons";
import { ContentSkeleton } from "@/components/ObjectChrome";
import { Shell } from "@/components/Shell";
import { api, Space } from "@/lib/api";

type SpaceRow = Space & Record<string, unknown>;

export default function SpacesSettingsPage() {
  const [spaces, setSpaces] = useState<Space[] | null>(null);
  const [open, setOpen] = useState(false);
  const [spaceName, setSpaceName] = useState("");
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState("");
  const [error, setError] = useState("");

  async function reload() {
    const data = await api<{ spaces: Space[] }>("/v1/spaces");
    setSpaces(data.spaces);
  }

  useEffect(() => {
    api<{ spaces: Space[] }>("/v1/spaces")
      .then((data) => setSpaces(data.spaces))
      .catch(() => setError("Settings are not available."));
  }, []);

  async function createSpace(event: FormEvent) {
    event.preventDefault();
    if (!spaceName.trim()) {
      setCreateError("Enter a space name.");
      return;
    }
    setCreating(true);
    setCreateError("");
    try {
      await api("/v1/admin/spaces", { method: "POST", body: JSON.stringify({ name: spaceName.trim() }) });
      setSpaceName("");
      setOpen(false);
      await reload();
    } catch {
      setCreateError("Could not create space. Try again.");
    } finally {
      setCreating(false);
    }
  }

  return (
    <Shell
      title="Spaces"
      action={
        <Button
          label="New space"
          variant="primary"
          icon={<Icon icon={PlusIcon} />}
          onClick={() => { setCreateError(""); setOpen(true); }}
        />
      }
    >
      <VStack gap={1}>
        <Heading level={1}>Spaces</Heading>
        <Text color="secondary" as="p">Spaces are the retrieval boundary for agent keys.</Text>
      </VStack>
      {error ? <Banner status="error" title={error} collapsible={false} /> : null}
      {!error && spaces === null ? <ContentSkeleton rows={3} /> : null}
      {!error && spaces && spaces.length === 0 ? (
        <EmptyState
          icon={<Icon icon={FolderIcon} size="lg" color="secondary" />}
          title="No spaces yet"
          description="Create a space to organize documents and scope agent keys."
          headingLevel={2}
        />
      ) : null}
      {!error && spaces && spaces.length > 0 ? (
        <Table
          data={spaces as SpaceRow[]}
          idKey="id"
          columns={[
            {
              key: "name",
              header: "Space",
              width: proportional(2),
              renderCell: (space) => (
                <HStack gap={2} vAlign="center">
                  <Icon icon={FolderIcon} size="sm" color="secondary" />
                  <Text weight="medium">{space.name || "Untitled space"}</Text>
                </HStack>
              ),
            },
            { key: "page_count", header: "Pages", width: pixel(80) },
            { key: "database_count", header: "Tables", width: pixel(80) },
            { key: "file_count", header: "Files", width: pixel(80) },
            { key: "id", header: "Rename", width: pixel(280), renderCell: (space) => <RenameSpace space={space} onSaved={reload} /> },
          ]}
        />
      ) : null}

      <Dialog isOpen={open} onOpenChange={setOpen} purpose="form">
        <DialogHeader title="New space" subtitle="Spaces separate retrieval boundaries for agent keys." onOpenChange={setOpen} />
        <VStack as="form" gap={3} padding={4} onSubmit={createSpace}>
          {createError ? <Banner status="error" title={createError} collapsible={false} /> : null}
          <TextInput label="Space name" value={spaceName} onChange={setSpaceName} hasAutoFocus isRequired />
          <HStack gap={2} hAlign="end">
            <Button label="Cancel" variant="secondary" isDisabled={creating} onClick={() => setOpen(false)} />
            <Button label="Create space" variant="primary" type="submit" isLoading={creating} />
          </HStack>
        </VStack>
      </Dialog>
    </Shell>
  );
}

function RenameSpace({ space, onSaved }: { space: Space; onSaved: () => Promise<void> }) {
  const [name, setName] = useState(space.name);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  return (
    <HStack
      as="form"
      gap={2}
      vAlign="end"
      onSubmit={async (e: FormEvent) => {
        e.preventDefault();
        const next = name.trim();
        if (!next || next === space.name) return;
        setSaving(true);
        try {
          await api(`/v1/admin/spaces/${space.id}`, { method: "PATCH", body: JSON.stringify({ name: next }) });
          await onSaved();
          setSaved(true);
          window.setTimeout(() => setSaved(false), 1800);
        } finally {
          setSaving(false);
        }
      }}
    >
      <TextInput label="Rename" value={name} onChange={setName} isLabelHidden />
      <Button
        label={saved ? "Saved" : "Save name"}
        variant="secondary"
        type="submit"
        isLoading={saving}
        isDisabled={!name.trim() || name.trim() === space.name}
      />
    </HStack>
  );
}
