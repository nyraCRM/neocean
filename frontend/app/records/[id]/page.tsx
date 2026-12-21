"use client";

import { Button } from "@astryxdesign/core/Button";
import { CheckboxInput } from "@astryxdesign/core/CheckboxInput";
import { DateInput } from "@astryxdesign/core/DateInput";
import { Heading } from "@astryxdesign/core/Heading";
import { HStack } from "@astryxdesign/core/HStack";
import { Link } from "@astryxdesign/core/Link";
import { List, ListItem } from "@astryxdesign/core/List";
import { NumberInput } from "@astryxdesign/core/NumberInput";
import { Selector } from "@astryxdesign/core/Selector";
import { Text } from "@astryxdesign/core/Text";
import { TextInput } from "@astryxdesign/core/TextInput";
import { VStack } from "@astryxdesign/core/VStack";
import { useParams, useRouter } from "next/navigation";
import { FormEvent, useEffect, useState } from "react";
import { DeleteControl, Provenance } from "@/components/ObjectChrome";
import { Shell } from "@/components/Shell";
import { api, objectHref } from "@/lib/api";

type RecordView = {
  id: string;
  space_name: string;
  title: string;
  properties: Record<string, unknown>;
  schema: { id: string; name: string; type: string; options?: string[] }[];
  parent_path: string[];
  children: { object_type: string; id: string; title: string }[];
  attachments: { id: string; filename: string }[];
  provenance: { actor_type: string; actor_name: string; updated_at: string };
};

export default function RecordPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [rec, setRec] = useState<RecordView | null>(null);
  const [error, setError] = useState("");
  const [edit, setEdit] = useState(false);
  const [draft, setDraft] = useState<Record<string, unknown>>({});
  const [saveError, setSaveError] = useState("");

  useEffect(() => {
    api<RecordView>(`/v1/records/${id}`)
      .then((r) => { setRec(r); setDraft(r.properties); })
      .catch(() => setError("This object is not available."));
  }, [id]);

  async function save(event: FormEvent) {
    event.preventDefault();
    try {
      const next = await api<RecordView>(`/v1/records/${id}`, { method: "PATCH", body: JSON.stringify({ properties: draft }) });
      setRec(next);
      setEdit(false);
    } catch {
      setSaveError("Save failed. The draft stays on this page.");
    }
  }

  return (
    <Shell title="Record" action={!edit && rec ? <Button label="Edit this record" variant="primary" onClick={() => setEdit(true)} /> : null}>
      {error ? <Text as="p">{error}</Text> : null}
      {rec && !edit ? (
        <VStack gap={4}>
          <Text color="secondary" as="p">
            <Link href="/browse">Browse</Link>
            {rec.parent_path.length ? ` / ${rec.parent_path.join(" / ")}` : ""}
          </Text>
          <Heading level={1}>{rec.title}</Heading>
          <Provenance {...rec.provenance} space_name={rec.space_name} />
          <VStack gap={2}>
            {rec.schema.map((prop) => (
              <HStack key={prop.id} gap={3}>
                <Text color="secondary">{prop.name}</Text>
                <Text>{String(rec.properties[prop.id] ?? "")}</Text>
              </HStack>
            ))}
          </VStack>
          <Heading level={2}>Attachments</Heading>
          <List>
            {rec.attachments.map((f) => <ListItem key={f.id} href={`/files/${f.id}`} label={f.filename} />)}
          </List>
          <Heading level={2}>Child pages and tables</Heading>
          <List>
            {rec.children.map((c) => <ListItem key={c.id} href={objectHref(c.object_type, c.id)} label={`${c.object_type} · ${c.title}`} />)}
          </List>
          <DeleteControl onDelete={async () => { await api(`/v1/records/${id}`, { method: "DELETE" }); router.push("/browse"); }} />
        </VStack>
      ) : null}
      {rec && edit ? (
        <VStack as="form" gap={3} onSubmit={save}>
          <Heading level={1}>Edit this record</Heading>
          {rec.schema.map((prop) => (
            <VStack key={prop.id} gap={1}>
              {field(prop, draft[prop.id], (v) => setDraft({ ...draft, [prop.id]: v }))}
            </VStack>
          ))}
          <HStack gap={2}>
            <Button label="Save changes" variant="primary" type="submit" />
            <Button label="Discard changes" variant="secondary" onClick={() => { setEdit(false); setDraft(rec.properties); }} />
          </HStack>
          {saveError ? <Text as="p">{saveError}</Text> : null}
        </VStack>
      ) : null}
    </Shell>
  );
}

function field(prop: { id: string; name: string; type: string; options?: string[] }, value: unknown, onChange: (v: unknown) => void) {
  if (prop.type === "checkbox") {
    return <CheckboxInput label={prop.name} value={Boolean(value)} onChange={onChange} />;
  }
  if (prop.type === "select") {
    return (
      <Selector
        label={prop.name}
        value={String(value ?? "")}
        onChange={onChange}
        options={[{ value: "", label: "None" }, ...(prop.options || []).map((o) => ({ value: o, label: o }))]}
      />
    );
  }
  if (prop.type === "number") {
    return <NumberInput label={prop.name} value={typeof value === "number" ? value : Number(value) || null} onChange={onChange} />;
  }
  if (prop.type === "date") {
    return <DateInput label={prop.name} value={(String(value ?? "") || undefined) as `${number}${number}${number}${number}-${number}${number}-${number}${number}` | undefined} onChange={(next) => onChange(next ?? "")} />;
  }
  return <TextInput label={prop.name} type={prop.type === "url" ? "url" : "text"} value={String(value ?? "")} onChange={onChange} />;
}
