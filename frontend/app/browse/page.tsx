"use client";

import { Banner } from "@astryxdesign/core/Banner";
import { EmptyState } from "@astryxdesign/core/EmptyState";
import { Heading } from "@astryxdesign/core/Heading";
import { HStack } from "@astryxdesign/core/HStack";
import { Icon } from "@astryxdesign/core/Icon";
import { Link } from "@astryxdesign/core/Link";
import { pixel, proportional, Table } from "@astryxdesign/core/Table";
import { Text } from "@astryxdesign/core/Text";
import { VStack } from "@astryxdesign/core/VStack";
import { useEffect, useState } from "react";
import { FolderIcon } from "@/components/Icons";
import { ContentSkeleton } from "@/components/ObjectChrome";
import { Shell } from "@/components/Shell";
import { api, Space } from "@/lib/api";

type SpaceRow = Space & Record<string, unknown>;

export default function BrowsePage() {
  const [spaces, setSpaces] = useState<Space[] | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api<{ spaces: Space[] }>("/v1/spaces")
      .then((d) => setSpaces(d.spaces))
      .catch(() => setError("Spaces could not be loaded."));
  }, []);

  return (
    <Shell title="Browse">
      <VStack gap={1}>
        <Heading level={1}>Browse</Heading>
        <Text color="secondary" as="p">Open a space folder to walk its pages, tables, and files.</Text>
      </VStack>
      {error ? <Banner status="error" title={error} collapsible={false} /> : null}
      {!error && spaces === null ? <ContentSkeleton rows={3} /> : null}
      {!error && spaces && spaces.length === 0 ? (
        <EmptyState
          icon={<Icon icon={FolderIcon} size="lg" color="secondary" />}
          title="No spaces yet"
          description="Create a space in Settings to start organizing pages, tables, and files."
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
              renderCell: (space) => (
                <HStack gap={2} vAlign="center">
                  <Icon icon={FolderIcon} size="sm" color="secondary" />
                  <Link href={`/browse/${space.id}`}>{space.name || "Untitled space"}</Link>
                </HStack>
              ),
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
    </Shell>
  );
}
