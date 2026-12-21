"use client";

import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { Dialog, DialogHeader } from "@astryxdesign/core/Dialog";
import { Divider } from "@astryxdesign/core/Divider";
import { EmptyState } from "@astryxdesign/core/EmptyState";
import { FileInput } from "@astryxdesign/core/FileInput";
import { Heading } from "@astryxdesign/core/Heading";
import { HStack } from "@astryxdesign/core/HStack";
import { Icon } from "@astryxdesign/core/Icon";
import { List, ListItem } from "@astryxdesign/core/List";
import { Text } from "@astryxdesign/core/Text";
import { TextInput } from "@astryxdesign/core/TextInput";
import { TreeList, type TreeListItemData } from "@astryxdesign/core/TreeList";
import { VStack } from "@astryxdesign/core/VStack";
import { useParams, useRouter } from "next/navigation";
import { FormEvent, useEffect, useState } from "react";
import { DocumentIcon, FileIcon, FolderIcon, ObjectIcon, PlusIcon, TableIcon } from "@/components/Icons";
import { ContentSkeleton, ObjectBreadcrumbs } from "@/components/ObjectChrome";
import { Shell } from "@/components/Shell";
import { api, objectHref } from "@/lib/api";

type Node = { object_type: string; id: string; title: string; children: Node[] };
type ModalKind = null | "page" | "table" | "file";

function toTree(nodes: Node[]): TreeListItemData[] {
  return nodes.map((node) => ({
    id: node.id,
    label: node.title,
    href: objectHref(node.object_type, node.id),
    startContent: <ObjectIcon type={node.object_type} size="sm" color="secondary" />,
    endContent: <Icon icon="chevronRight" size="sm" color="secondary" />,
    children: node.children.length ? toTree(node.children) : undefined,
  }));
}

export default function SpaceBrowsePage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [data, setData] = useState<{ space: { name: string }; tree: Node[]; files: { id: string; filename: string }[] } | null>(null);
  const [error, setError] = useState("");
  const [modal, setModal] = useState<ModalKind>(null);
  const [pageTitle, setPageTitle] = useState("");
  const [tableTitle, setTableTitle] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");

  useEffect(() => {
    api<typeof data>(`/v1/spaces/${id}/tree`)
      .then(setData)
      .catch(() => setError("This object is not available."));
  }, [id]);

  function openModal(kind: ModalKind) {
    setFormError("");
    setModal(kind);
  }

  async function createPage(event: FormEvent) {
    event.preventDefault();
    if (!pageTitle.trim()) {
      setFormError("Enter a page title.");
      return;
    }
    setSubmitting(true);
    setFormError("");
    try {
      const page = await api<{ id: string }>("/v1/pages", {
        method: "POST",
        body: JSON.stringify({ space_id: id, parent: { kind: "space", id }, title: pageTitle.trim(), body: "" }),
      });
      setModal(null);
      router.push(`/pages/${page.id}`);
    } catch {
      setFormError("Could not create page. Try again.");
      setSubmitting(false);
    }
  }

  async function createTable(event: FormEvent) {
    event.preventDefault();
    if (!tableTitle.trim()) {
      setFormError("Enter a table title.");
      return;
    }
    setSubmitting(true);
    setFormError("");
    try {
      const db = await api<{ id: string }>("/v1/databases", {
        method: "POST",
        body: JSON.stringify({ space_id: id, parent: { kind: "space", id }, title: tableTitle.trim() }),
      });
      setModal(null);
      router.push(`/databases/${db.id}`);
    } catch {
      setFormError("Could not create table. Try again.");
      setSubmitting(false);
    }
  }

  async function upload(event: FormEvent) {
    event.preventDefault();
    if (!file) {
      setFormError("Choose a file to upload.");
      return;
    }
    setSubmitting(true);
    setFormError("");
    try {
      const form = new FormData();
      form.set("space_id", id);
      form.set("file", file);
      const uploaded = await api<{ id: string }>("/v1/files", { method: "POST", body: form });
      setModal(null);
      router.push(`/files/${uploaded.id}`);
    } catch {
      setFormError("Could not upload file. Try again.");
      setSubmitting(false);
    }
  }

  return (
    <Shell
      title="Browse"
      action={
        data ? (
          <HStack gap={2} wrap="wrap">
            <Button label="New page" variant="primary" icon={<Icon icon={PlusIcon} />} onClick={() => openModal("page")} />
            <Button label="New table" variant="secondary" icon={<Icon icon={TableIcon} />} onClick={() => openModal("table")} />
            <Button label="Upload file" variant="secondary" icon={<Icon icon="upload" />} onClick={() => openModal("file")} />
          </HStack>
        ) : null
      }
    >
      {error ? <Banner status="error" title={error} collapsible={false} /> : null}
      {!error && !data ? <ContentSkeleton rows={5} /> : null}
      {data ? (
        <VStack gap={5}>
          <VStack gap={2}>
            <ObjectBreadcrumbs spaceName={data.space.name || "Untitled space"} />
            <HStack gap={2} vAlign="center">
              <Icon icon={FolderIcon} size="md" color="secondary" />
              <Heading level={1}>{data.space.name || "Untitled space"}</Heading>
            </HStack>
            <Text color="secondary" as="p">Pages, tables, and files inside this space.</Text>
          </VStack>

          <VStack gap={2}>
            <Heading level={2}>Pages and tables</Heading>
            {data.tree.length ? (
              <TreeList items={toTree(data.tree)} aria-label="Pages and tables" />
            ) : (
              <EmptyState
                isCompact
                icon={<Icon icon={DocumentIcon} size="md" color="secondary" />}
                title="No pages or tables yet"
                description="Create a page or table to start structuring knowledge in this space."
                actions={
                  <HStack gap={2}>
                    <Button label="New page" variant="primary" size="sm" onClick={() => openModal("page")} />
                    <Button label="New table" variant="secondary" size="sm" onClick={() => openModal("table")} />
                  </HStack>
                }
              />
            )}
          </VStack>

          <Divider />

          <VStack gap={2}>
            <Heading level={2}>Files</Heading>
            {data.files.length ? (
              <List hasDividers>
                {data.files.map((item) => (
                  <ListItem
                    key={item.id}
                    href={`/files/${item.id}`}
                    label={item.filename}
                    startContent={<Icon icon={FileIcon} size="sm" color="secondary" />}
                    endContent={<Icon icon="chevronRight" size="sm" color="secondary" />}
                  />
                ))}
              </List>
            ) : (
              <EmptyState
                isCompact
                icon={<Icon icon={FileIcon} size="md" color="secondary" />}
                title="No files yet"
                description="Upload a PDF, CSV, or image to store and index it in this space."
                actions={<Button label="Upload file" variant="secondary" size="sm" icon={<Icon icon="upload" />} onClick={() => openModal("file")} />}
              />
            )}
          </VStack>
        </VStack>
      ) : null}

      <Dialog isOpen={modal === "page"} onOpenChange={(next) => !next && setModal(null)} purpose="form">
        <DialogHeader title="New page" subtitle="Create a markdown page in this space." onOpenChange={(next) => !next && setModal(null)} />
        <VStack as="form" gap={3} padding={4} onSubmit={createPage}>
          {formError ? <Banner status="error" title={formError} collapsible={false} /> : null}
          <TextInput label="Page title" value={pageTitle} onChange={setPageTitle} hasAutoFocus isRequired />
          <HStack gap={2} hAlign="end">
            <Button label="Cancel" variant="secondary" isDisabled={submitting} onClick={() => setModal(null)} />
            <Button label="Create page" variant="primary" type="submit" isLoading={submitting} />
          </HStack>
        </VStack>
      </Dialog>

      <Dialog isOpen={modal === "table"} onOpenChange={(next) => !next && setModal(null)} purpose="form">
        <DialogHeader title="New table" subtitle="Create a structured table in this space." onOpenChange={(next) => !next && setModal(null)} />
        <VStack as="form" gap={3} padding={4} onSubmit={createTable}>
          {formError ? <Banner status="error" title={formError} collapsible={false} /> : null}
          <TextInput label="Table title" value={tableTitle} onChange={setTableTitle} hasAutoFocus isRequired />
          <HStack gap={2} hAlign="end">
            <Button label="Cancel" variant="secondary" isDisabled={submitting} onClick={() => setModal(null)} />
            <Button label="Create table" variant="primary" type="submit" isLoading={submitting} />
          </HStack>
        </VStack>
      </Dialog>

      <Dialog isOpen={modal === "file"} onOpenChange={(next) => !next && setModal(null)} purpose="form">
        <DialogHeader title="Upload file" subtitle="Original files stay intact and extracted text is indexed for search." onOpenChange={(next) => !next && setModal(null)} />
        <VStack as="form" gap={3} padding={4} onSubmit={upload}>
          {formError ? <Banner status="error" title={formError} collapsible={false} /> : null}
          <FileInput label="File" value={file} onChange={(next) => setFile(Array.isArray(next) ? next[0] ?? null : next)} />
          <HStack gap={2} hAlign="end">
            <Button label="Cancel" variant="secondary" isDisabled={submitting} onClick={() => setModal(null)} />
            <Button label="Upload file" variant="primary" type="submit" isLoading={submitting} />
          </HStack>
        </VStack>
      </Dialog>
    </Shell>
  );
}
