"use client";

import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { Divider } from "@astryxdesign/core/Divider";
import { Heading } from "@astryxdesign/core/Heading";
import { HStack } from "@astryxdesign/core/HStack";
import { Icon } from "@astryxdesign/core/Icon";
import { List, ListItem } from "@astryxdesign/core/List";
import { Text } from "@astryxdesign/core/Text";
import { TextArea } from "@astryxdesign/core/TextArea";
import { TextInput } from "@astryxdesign/core/TextInput";
import { VStack } from "@astryxdesign/core/VStack";
import { useParams, useRouter } from "next/navigation";
import { FormEvent, KeyboardEvent, useEffect, useRef, useState } from "react";
import { DocumentIcon, ObjectIcon } from "@/components/Icons";
import { ContentSkeleton, DeleteControl, ObjectBreadcrumbs, Provenance } from "@/components/ObjectChrome";
import { Shell } from "@/components/Shell";
import { api, objectHref } from "@/lib/api";
import { continueList, indentLine } from "@/lib/authoring";
import { Markdown } from "@/lib/markdown";

type Page = {
  id: string;
  space_id: string;
  space_name: string;
  title: string;
  body: string;
  parent_path: string[];
  children: { object_type: string; id: string; title: string }[];
  provenance: { actor_type: string; actor_name: string; updated_at: string };
};

export default function PageView() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [page, setPage] = useState<Page | null>(null);
  const [error, setError] = useState("");
  const [edit, setEdit] = useState(false);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const bodyRef = useRef<HTMLTextAreaElement>(null);

  /**
   * Enter continues a list; Tab indents the current line. Both write straight
   * to the textarea and set the caret, so the controlled value stays in sync.
   */
  function onBodyKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    const el = event.currentTarget;
    const caret = el.selectionStart ?? body.length;

    if (event.key === "Enter" && !event.shiftKey) {
      const next = continueList(el.value, caret);
      if (next.value !== el.value) {
        event.preventDefault();
        setBody(next.value);
        requestAnimationFrame(() => el.setSelectionRange(next.caret, next.caret));
      }
      return;
    }

    if (event.key === "Tab") {
      event.preventDefault();
      const next = indentLine(el.value, caret, event.shiftKey);
      setBody(next.value);
      requestAnimationFrame(() => el.setSelectionRange(next.caret, next.caret));
    }
  }

  useEffect(() => {
    api<Page>(`/v1/pages/${id}`)
      .then((p) => { setPage(p); setTitle(p.title); setBody(p.body); })
      .catch(() => setError("This object is not available."));
  }, [id]);

  async function save(event: FormEvent) {
    event.preventDefault();
    setSaveError("");
    setSaving(true);
    try {
      const next = await api<Page>(`/v1/pages/${id}`, { method: "PATCH", body: JSON.stringify({ title, body }) });
      setPage(next);
      setEdit(false);
    } catch {
      setSaveError("Save failed. The draft stays on this page.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Shell
      title="Page"
      action={!edit && page ? <Button label="Edit page" variant="primary" onClick={() => setEdit(true)} /> : null}
    >
      {error ? <Banner status="error" title={error} collapsible={false} /> : null}
      {!error && !page ? <ContentSkeleton rows={5} /> : null}
      {page && !edit ? (
        <VStack gap={5}>
          <VStack gap={2}>
            <ObjectBreadcrumbs
              spaceName={page.space_name}
              spaceId={page.space_id}
              parentPath={page.parent_path}
              current={page.title}
            />
            <HStack gap={2} vAlign="center">
              <Icon icon={DocumentIcon} size="md" color="secondary" />
              <Heading level={1}>{page.title}</Heading>
            </HStack>
            <Provenance {...page.provenance} space_name={page.space_name} />
          </VStack>

          <Divider />

          {page.body.trim() ? (
            <Markdown source={page.body} />
          ) : (
            <Text color="secondary" as="p">This page has no content yet.</Text>
          )}

          {page.children.length > 0 ? (
            <VStack gap={2}>
              <Divider />
              <Heading level={2}>Child pages and tables</Heading>
              <List hasDividers>
                {page.children.map((child) => (
                  <ListItem
                    key={child.id}
                    href={objectHref(child.object_type, child.id)}
                    label={child.title}
                    startContent={<ObjectIcon type={child.object_type} size="sm" color="secondary" />}
                    endContent={<Icon icon="chevronRight" size="sm" color="secondary" />}
                  />
                ))}
              </List>
            </VStack>
          ) : null}

          <DeleteControl
            label="Delete page"
            onDelete={async () => {
              await api(`/v1/pages/${id}`, { method: "DELETE" });
              router.push(`/browse/${page.space_id}`);
            }}
          />
        </VStack>
      ) : null}
      {page && edit ? (
        <VStack as="form" gap={4} onSubmit={save}>
          <VStack gap={1}>
            <ObjectBreadcrumbs
              spaceName={page.space_name}
              spaceId={page.space_id}
              parentPath={page.parent_path}
              current={page.title}
            />
            <Heading level={1}>Edit page</Heading>
          </VStack>
          {saveError ? <Banner status="error" title={saveError} collapsible={false} /> : null}
          <TextInput label="Title" value={title} onChange={setTitle} isRequired />
          <TextArea
            label="Markdown"
            value={body}
            onChange={setBody}
            rows={16}
            ref={bodyRef}
            onKeyDown={onBodyKeyDown}
            description="Enter continues a list. Tab indents. Blank list item ends the list."
          />
          <HStack gap={2}>
            <Button label="Save changes" variant="primary" type="submit" isLoading={saving} />
            <Button
              label="Discard changes"
              variant="secondary"
              isDisabled={saving}
              onClick={() => { setEdit(false); setSaveError(""); setTitle(page.title); setBody(page.body); }}
            />
          </HStack>
        </VStack>
      ) : null}
    </Shell>
  );
}
