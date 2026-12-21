"use client";

import { Heading } from "@astryxdesign/core/Heading";
import { Link } from "@astryxdesign/core/Link";
import { pixel, proportional, Table } from "@astryxdesign/core/Table";
import { Text } from "@astryxdesign/core/Text";
import { VStack } from "@astryxdesign/core/VStack";
import { useEffect, useState } from "react";
import { Shell } from "@/components/Shell";
import { api, Space } from "@/lib/api";

type SpaceRow = Space & Record<string, unknown>;

export default function BrowsePage() {
  const [spaces, setSpaces] = useState<Space[]>([]);
  useEffect(() => {
    api<{ spaces: Space[] }>("/v1/spaces").then((d) => setSpaces(d.spaces)).catch(() => undefined);
  }, []);
  return (
    <Shell title="Browse">
      <VStack gap={2}>
        <Heading level={1}>Browse</Heading>
        <Text color="secondary" as="p">Open a space to walk its pages, tables, and files.</Text>
      </VStack>
      <Table
        data={spaces as SpaceRow[]}
        idKey="id"
        hasHover
        columns={[
          { key: "name", header: "Space", width: proportional(2), renderCell: (space) => <Link href={`/browse/${space.id}`}>{space.name}</Link> },
          { key: "page_count", header: "Pages", width: pixel(80) },
          { key: "database_count", header: "Tables", width: pixel(80) },
          { key: "file_count", header: "Files", width: pixel(80) },
        ]}
      />
    </Shell>
  );
}
