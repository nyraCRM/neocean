"use client";

import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { CheckboxInput } from "@astryxdesign/core/CheckboxInput";
import { DateInput } from "@astryxdesign/core/DateInput";
import { Divider } from "@astryxdesign/core/Divider";
import { Heading } from "@astryxdesign/core/Heading";
import { HStack } from "@astryxdesign/core/HStack";
import { Icon } from "@astryxdesign/core/Icon";
import { List, ListItem } from "@astryxdesign/core/List";
import { NumberInput } from "@astryxdesign/core/NumberInput";
import { Section } from "@astryxdesign/core/Section";
import { Selector } from "@astryxdesign/core/Selector";
import { Text } from "@astryxdesign/core/Text";
import { TextInput } from "@astryxdesign/core/TextInput";
import { VStack } from "@astryxdesign/core/VStack";
import { useParams, useRouter } from "next/navigation";
import { FormEvent, useEffect, useState } from "react";
import { FileIcon, ObjectIcon, RecordIcon } from "@/components/Icons";
import { ContentSkeleton, DeleteControl, ObjectBreadcrumbs, Provenance } from "@/components/ObjectChrome";
import { Shell } from "@/components/Shell";
import { api, objectHref } from "@/lib/api";

type RecordView = {
  id: string;
  space_id?: string;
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
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");

  useEffect(() => {
    api<RecordView>(`/v1/records/${id}`)
      .then((r) => { setRec(r); setDraft(r.properties); })
      .catch(() => setError("This object is not available."));
  }, [id]);

  async function save(event: FormEvent) {
    event.preventDefault();
    setSaveError("");
    setSaving(true);
    try {
      const next = await api<RecordView>(`/v1/records/${id}`, { method: "PATCH", body: JSON.stringify({ properties: draft }) });
      setRec(next);
      setEdit(false);
    } catch {
      setSaveError("Save failed. The draft stays on this page.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Shell title="Record" action={!edit && rec ? <Button label="Edit record" variant="primary" onClick={() => setEdit(true)} /> : null}>
      {error ? <Banner status="error" title={error} collapsible={false} /> : null}
      {!error && !rec ? <ContentSkeleton rows={5} /> : null}
      {rec && !edit ? (
        <VStack gap={5}>
          <VStack gap={2}>
            <ObjectBreadcrumbs
              spaceName={rec.space_name}
              spaceId={rec.space_id}
              parentPath={rec.parent_path}
              current={rec.title}
            />
            <HStack gap={2} vAlign="center">
              <Icon icon={RecordIcon} size="md" color="secondary" />
              <Heading level={1}>{rec.title}</Heading>
            </HStack>
            <Provenance {...rec.provenance} space_name={rec.space_name} />
          </VStack>

          <Section variant="muted" padding={4}>
            <VStack gap={3}>
              {rec.schema.map((prop) => {
                const raw = rec.properties[prop.id];
                const display = raw === undefined || raw === null || raw === "" ? "—" : String(raw);
                return (
                  <HStack key={prop.id} gap={4} vAlign="start">
                    <Text color="secondary" weight="medium" style={{ minWidth: 140 }}>{prop.name}</Text>
                    <Text>{display}</Text>
                  </HStack>
                );
              })}
            </VStack>
          </Section>

          {rec.attachments.length > 0 ? (
            <VStack gap={2}>
              <Divider />
              <Heading level={2}>Attachments</Heading>
              <List hasDividers>
                {rec.attachments.map((f) => (
                  <ListItem
                    key={f.id}
                    href={`/files/${f.id}`}
                    label={f.filename}
                    startContent={<Icon icon={FileIcon} size="sm" color="secondary" />}
                    endContent={<Icon icon="chevronRight" size="sm" color="secondary" />}
                  />
                ))}
              </List>
            </VStack>
          ) : null}

          {rec.children.length > 0 ? (
            <VStack gap={2}>
              <Divider />
              <Heading level={2}>Child pages and tables</Heading>
              <List hasDividers>
                {rec.children.map((c) => (
                  <ListItem
                    key={c.id}
                    href={objectHref(c.object_type, c.id)}
                    label={c.title}
                    startContent={<ObjectIcon type={c.object_type} size="sm" color="secondary" />}
                    endContent={<Icon icon="chevronRight" size="sm" color="secondary" />}
                  />
                ))}
              </List>
            </VStack>
          ) : null}

          <DeleteControl
            label="Delete record"
            onDelete={async () => {
              await api(`/v1/records/${id}`, { method: "DELETE" });
              router.push(rec.space_id ? `/browse/${rec.space_id}` : "/browse");
            }}
          />
        </VStack>
      ) : null}
      {rec && edit ? (
        <VStack as="form" gap={4} onSubmit={save}>
          <VStack gap={1}>
            <ObjectBreadcrumbs
              spaceName={rec.space_name}
              spaceId={rec.space_id}
              parentPath={rec.parent_path}
              current={rec.title}
            />
            <Heading level={1}>Edit record</Heading>
          </VStack>
          {saveError ? <Banner status="error" title={saveError} collapsible={false} /> : null}
          {rec.schema.map((prop) => (
            <VStack key={prop.id} gap={1}>
              {field(prop, draft[prop.id], (v) => setDraft({ ...draft, [prop.id]: v }))}
            </VStack>
          ))}
          <HStack gap={2}>
            <Button label="Save changes" variant="primary" type="submit" isLoading={saving} />
            <Button
              label="Discard changes"
              variant="secondary"
              isDisabled={saving}
              onClick={() => { setEdit(false); setSaveError(""); setDraft(rec.properties); }}
            />
          </HStack>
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
