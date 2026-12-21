"use client";

import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { ContextMenu, ContextMenuItem } from "@astryxdesign/core/ContextMenu";
import { Dialog, DialogHeader } from "@astryxdesign/core/Dialog";
import { EmptyState } from "@astryxdesign/core/EmptyState";
import { Heading } from "@astryxdesign/core/Heading";
import { HStack } from "@astryxdesign/core/HStack";
import { Icon } from "@astryxdesign/core/Icon";
import { Link } from "@astryxdesign/core/Link";
import { pixel, proportional, Table } from "@astryxdesign/core/Table";
import { Text } from "@astryxdesign/core/Text";
import { TextInput } from "@astryxdesign/core/TextInput";
import { VStack } from "@astryxdesign/core/VStack";
import { FormEvent, KeyboardEvent, useEffect, useState } from "react";
import { FolderIcon, PencilIcon, PlusIcon } from "@/components/Icons";
import { ContentSkeleton } from "@/components/ObjectChrome";
import { Shell } from "@/components/Shell";
import { api, Space } from "@/lib/api";

type SpaceRow = Space & Record<string, unknown>;

export default function SpacesPage() {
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
      .catch(() => setError("Spaces could not be loaded."));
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
        <Text color="secondary" as="p">Create and organize workspace spaces. Spaces are the retrieval boundary for agent keys.</Text>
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
          hasHover
          columns={[
            {
              key: "name",
              header: "Space",
              width: proportional(2),
              renderCell: (space) => <SpaceNameCell space={space} onSaved={reload} />,
            },
            { key: "page_count", header: "Pages", width: pixel(88) },
            { key: "database_count", header: "Tables", width: pixel(88) },
            { key: "file_count", header: "Files", width: pixel(88) },
            {
              key: "id",
              header: "",
              width: pixel(40),
              align: "end",
              renderCell: (space) => (
                <Link href={`/browse/${space.id}`} aria-label={`Open ${space.name || "space"}`}>
                  <Icon icon="chevronRight" size="sm" color="secondary" />
                </Link>
              ),
            },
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

function SpaceNameCell({ space, onSaved }: { space: Space; onSaved: () => Promise<void> }) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(space.name);
  const [saving, setSaving] = useState(false);

  function startEdit() {
    setName(space.name);
    setEditing(true);
  }

  function cancelEdit() {
    setName(space.name);
    setEditing(false);
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Escape") {
      event.preventDefault();
      cancelEdit();
    }
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    const next = name.trim();
    if (!next || next === space.name) {
      cancelEdit();
      return;
    }
    setSaving(true);
    try {
      await api(`/v1/admin/spaces/${space.id}`, { method: "PATCH", body: JSON.stringify({ name: next }) });
      await onSaved();
      setEditing(false);
    } finally {
      setSaving(false);
    }
  }

  if (editing) {
    return (
      <HStack as="form" gap={2} vAlign="center" onSubmit={save}>
        <Icon icon={FolderIcon} size="sm" color="secondary" />
        <TextInput
          label="Rename space"
          value={name}
          onChange={setName}
          onKeyDown={onKeyDown}
          isLabelHidden
          hasAutoFocus
        />
        <Button label="Save" variant="primary" size="sm" type="submit" isLoading={saving} />
        <Button label="Cancel" variant="ghost" size="sm" isDisabled={saving} onClick={cancelEdit} />
      </HStack>
    );
  }

  return (
    <ContextMenu
      label={`Actions for ${space.name || "Untitled space"}`}
      menuContent={
        <ContextMenuItem
          label="Rename"
          icon={<Icon icon={PencilIcon} size="sm" />}
          onClick={startEdit}
        />
      }
    >
      <HStack gap={2} vAlign="center">
        <Icon icon={FolderIcon} size="sm" color="secondary" />
        <Link href={`/browse/${space.id}`}>{space.name || "Untitled space"}</Link>
        <Button
          label={`Rename ${space.name || "space"}`}
          tooltip="Rename space"
          variant="ghost"
          size="sm"
          isIconOnly
          icon={<Icon icon={PencilIcon} size="sm" color="secondary" />}
          onClick={startEdit}
        />
      </HStack>
    </ContextMenu>
  );
}
