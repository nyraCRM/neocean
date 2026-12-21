"use client";

import { Button } from "@astryxdesign/core/Button";
import { FileInput } from "@astryxdesign/core/FileInput";
import { Heading } from "@astryxdesign/core/Heading";
import { Link } from "@astryxdesign/core/Link";
import { List, ListItem } from "@astryxdesign/core/List";
import { Text } from "@astryxdesign/core/Text";
import { TextInput } from "@astryxdesign/core/TextInput";
import { TreeList, type TreeListItemData } from "@astryxdesign/core/TreeList";
import { VStack } from "@astryxdesign/core/VStack";
import { useParams, useRouter } from "next/navigation";
import { FormEvent, useEffect, useState } from "react";
import { Shell } from "@/components/Shell";
import { api, objectHref } from "@/lib/api";

type Node = { object_type: string; id: string; title: string; children: Node[] };

function toTree(nodes: Node[]): TreeListItemData[] {
  return nodes.map((node) => ({
    id: node.id,
    label: `${node.object_type} · ${node.title}`,
    href: objectHref(node.object_type, node.id),
    children: node.children.length ? toTree(node.children) : undefined,
  }));
}

export default function SpaceBrowsePage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [data, setData] = useState<{ space: { name: string }; tree: Node[]; files: { id: string; filename: string }[] } | null>(null);
  const [error, setError] = useState("");
  const [pageTitle, setPageTitle] = useState("");
  const [tableTitle, setTableTitle] = useState("");
  const [file, setFile] = useState<File | null>(null);
  useEffect(() => {
    api<typeof data>(`/v1/spaces/${id}/tree`).then(setData).catch(() => setError("This object is not available."));
  }, [id]);

  async function createPage(event: FormEvent) {
    event.preventDefault();
    const page = await api<{ id: string }>("/v1/pages", {
      method: "POST",
      body: JSON.stringify({ space_id: id, parent: { kind: "space", id }, title: pageTitle, body: "" }),
    });
    router.push(`/pages/${page.id}`);
  }

  async function createTable(event: FormEvent) {
    event.preventDefault();
    const db = await api<{ id: string }>("/v1/databases", {
      method: "POST",
      body: JSON.stringify({ space_id: id, parent: { kind: "space", id }, title: tableTitle }),
    });
    router.push(`/databases/${db.id}`);
  }

  async function upload(event: FormEvent) {
    event.preventDefault();
    if (!file) return;
    const form = new FormData();
    form.set("space_id", id);
    form.set("file", file);
    const uploaded = await api<{ id: string }>("/v1/files", { method: "POST", body: form });
    router.push(`/files/${uploaded.id}`);
  }

  return (
    <Shell title="Browse">
      {error ? <Text as="p">{error}</Text> : null}
      {data ? (
        <VStack gap={4}>
          <Text color="secondary" as="p"><Link href="/browse">Browse</Link> / {data.space.name}</Text>
          <VStack gap={2}>
            <Heading level={1}>{data.space.name}</Heading>
            <Text color="secondary" as="p">Pages and tables in this space, then files.</Text>
          </VStack>
          {data.tree.length ? <TreeList items={toTree(data.tree)} /> : <Text color="secondary" as="p">No pages in this space.</Text>}
          <Heading level={2}>Files</Heading>
          <List>
            {data.files.map((item) => (
              <ListItem key={item.id} href={`/files/${item.id}`} label={item.filename} />
            ))}
          </List>
          <VStack as="form" gap={3} maxWidth={640} onSubmit={createPage}>
            <TextInput label="Page title" value={pageTitle} onChange={setPageTitle} />
            <Button label="Create page" variant="secondary" type="submit" />
          </VStack>
          <VStack as="form" gap={3} maxWidth={640} onSubmit={createTable}>
            <TextInput label="Table title" value={tableTitle} onChange={setTableTitle} />
            <Button label="Create table" variant="secondary" type="submit" />
          </VStack>
          <VStack as="form" gap={3} maxWidth={640} onSubmit={upload}>
            <FileInput label="File" value={file} onChange={(next) => setFile(Array.isArray(next) ? next[0] ?? null : next)} />
            <Button label="Upload file" variant="secondary" type="submit" />
          </VStack>
        </VStack>
      ) : null}
    </Shell>
  );
}
