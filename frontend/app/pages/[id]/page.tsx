"use client";

import { Button } from "@astryxdesign/core/Button";
import { Heading } from "@astryxdesign/core/Heading";
import { HStack } from "@astryxdesign/core/HStack";
import { Link } from "@astryxdesign/core/Link";
import { List, ListItem } from "@astryxdesign/core/List";
import { Text } from "@astryxdesign/core/Text";
import { TextArea } from "@astryxdesign/core/TextArea";
import { TextInput } from "@astryxdesign/core/TextInput";
import { VStack } from "@astryxdesign/core/VStack";
import { useParams, useRouter } from "next/navigation";
import { FormEvent, useEffect, useState } from "react";
import { DeleteControl, Provenance } from "@/components/ObjectChrome";
import { Shell } from "@/components/Shell";
import { api, objectHref } from "@/lib/api";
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
  const [saveError, setSaveError] = useState("");

  useEffect(() => {
    api<Page>(`/v1/pages/${id}`)
      .then((p) => { setPage(p); setTitle(p.title); setBody(p.body); })
      .catch(() => setError("This object is not available."));
  }, [id]);

  async function save(event: FormEvent) {
    event.preventDefault();
    setSaveError("");
    try {
      const next = await api<Page>(`/v1/pages/${id}`, { method: "PATCH", body: JSON.stringify({ title, body }) });
      setPage(next);
      setEdit(false);
    } catch {
      setSaveError("Save failed. The draft stays on this page.");
    }
  }

  return (
    <Shell
      title="Page"
      action={!edit && page ? <Button label="Edit this page" variant="primary" onClick={() => setEdit(true)} /> : null}
    >
      {error ? <Text as="p">{error}</Text> : null}
      {page && !edit ? (
        <VStack gap={4}>
          <Text color="secondary" as="p">
            <Link href="/browse">Browse</Link>
            {page.parent_path.length ? ` / ${page.parent_path.join(" / ")}` : ""}
          </Text>
          <Heading level={1}>{page.title}</Heading>
          <Provenance {...page.provenance} space_name={page.space_name} />
          <Markdown source={page.body} />
          <Heading level={2}>Child pages and tables</Heading>
          <List>
            {page.children.map((child) => (
              <ListItem key={child.id} href={objectHref(child.object_type, child.id)} label={`${child.object_type} · ${child.title}`} />
            ))}
          </List>
          <DeleteControl onDelete={async () => { await api(`/v1/pages/${id}`, { method: "DELETE" }); router.push("/browse"); }} />
        </VStack>
      ) : null}
      {page && edit ? (
        <VStack as="form" gap={3} onSubmit={save}>
          <Heading level={1}>Edit this page</Heading>
          <TextInput label="Title" value={title} onChange={setTitle} />
          <TextArea label="Markdown" value={body} onChange={setBody} rows={16} />
          <HStack gap={2}>
            <Button label="Save changes" variant="primary" type="submit" />
            <Button label="Discard changes" variant="secondary" onClick={() => { setEdit(false); setTitle(page.title); setBody(page.body); }} />
          </HStack>
          {saveError ? <Text as="p">{saveError}</Text> : null}
        </VStack>
      ) : null}
    </Shell>
  );
}
