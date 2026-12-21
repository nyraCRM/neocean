"use client";

import { Button } from "@astryxdesign/core/Button";
import { Heading } from "@astryxdesign/core/Heading";
import { HStack } from "@astryxdesign/core/HStack";
import { pixel, proportional, Table } from "@astryxdesign/core/Table";
import { Text } from "@astryxdesign/core/Text";
import { TextInput } from "@astryxdesign/core/TextInput";
import { VStack } from "@astryxdesign/core/VStack";
import { FormEvent, useEffect, useState } from "react";
import { Shell } from "@/components/Shell";
import { api, Space } from "@/lib/api";

type SpaceRow = Space & Record<string, unknown>;

export default function SpacesSettingsPage() {
  const [spaces, setSpaces] = useState<Space[]>([]);
  const [spaceName, setSpaceName] = useState("");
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

  return (
    <Shell title="Spaces">
      <VStack gap={2}>
        <Heading level={1}>Spaces</Heading>
        <Text color="secondary" as="p">Spaces are the retrieval boundary for agent keys.</Text>
      </VStack>
      {error ? <Text as="p">{error}</Text> : null}
      <Table
        data={spaces as SpaceRow[]}
        idKey="id"
        columns={[
          { key: "name", header: "Space", width: proportional(2), renderCell: (space) => space.name || "Untitled space" },
          { key: "page_count", header: "Pages", width: pixel(80) },
          { key: "database_count", header: "Tables", width: pixel(80) },
          { key: "file_count", header: "Files", width: pixel(80) },
          { key: "id", header: "Rename", width: pixel(280), renderCell: (space) => <RenameSpace space={space} onSaved={reload} /> },
        ]}
      />
      <VStack as="form" gap={3} onSubmit={async (e: FormEvent) => {
        e.preventDefault();
        await api("/v1/admin/spaces", { method: "POST", body: JSON.stringify({ name: spaceName }) });
        setSpaceName("");
        await reload();
      }}>
        <TextInput label="Space name" value={spaceName} onChange={setSpaceName} />
        <Button label="Create space" variant="primary" type="submit" />
      </VStack>
    </Shell>
  );
}

function RenameSpace({ space, onSaved }: { space: Space; onSaved: () => Promise<void> }) {
  const [name, setName] = useState(space.name);
  return (
    <HStack as="form" gap={2} vAlign="end" onSubmit={async (e: FormEvent) => {
      e.preventDefault();
      const next = name.trim();
      if (!next) return;
      await api(`/v1/admin/spaces/${space.id}`, { method: "PATCH", body: JSON.stringify({ name: next }) });
      await onSaved();
    }}>
      <TextInput label="Rename" value={name} onChange={setName} isLabelHidden />
      <Button label="Save name" variant="secondary" type="submit" />
    </HStack>
  );
}
