"use client";

import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { Heading } from "@astryxdesign/core/Heading";
import { HStack } from "@astryxdesign/core/HStack";
import { Icon } from "@astryxdesign/core/Icon";
import { Section } from "@astryxdesign/core/Section";
import { Text } from "@astryxdesign/core/Text";
import { TextInput } from "@astryxdesign/core/TextInput";
import { VStack } from "@astryxdesign/core/VStack";
import { useParams, useRouter } from "next/navigation";
import { FormEvent, useEffect, useState } from "react";
import { FileIcon } from "@/components/Icons";
import { ContentSkeleton, DeleteControl, formatBytes, ObjectBreadcrumbs, Provenance } from "@/components/ObjectChrome";
import { Shell } from "@/components/Shell";
import { api, fileUrl } from "@/lib/api";

type FileView = {
  id: string;
  space_id?: string;
  space_name: string;
  filename: string;
  media_type: string;
  size_bytes: number;
  extracted_text: string | null;
  extraction_ok: boolean | null;
  provenance: { actor_type: string; actor_name: string; updated_at: string };
};

export default function FilePage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [file, setFile] = useState<FileView | null>(null);
  const [error, setError] = useState("");
  const [edit, setEdit] = useState(false);
  const [filename, setFilename] = useState("");
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");

  useEffect(() => {
    api<FileView>(`/v1/files/${id}`)
      .then((f) => { setFile(f); setFilename(f.filename); })
      .catch(() => setError("This object is not available."));
  }, [id]);

  async function save(event: FormEvent) {
    event.preventDefault();
    setSaveError("");
    setSaving(true);
    try {
      const next = await api<FileView>(`/v1/files/${id}`, { method: "PATCH", body: JSON.stringify({ filename }) });
      setFile(next);
      setEdit(false);
    } catch {
      setSaveError("Save failed. The draft stays on this page.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Shell
      title="File"
      action={
        !edit && file ? (
          <HStack gap={2}>
            <Button label="Download original" variant="secondary" icon={<Icon icon="externalLink" />} href={fileUrl(file.id)} />
            <Button label="Rename file" variant="primary" onClick={() => setEdit(true)} />
          </HStack>
        ) : null
      }
    >
      {error ? <Banner status="error" title={error} collapsible={false} /> : null}
      {!error && !file ? <ContentSkeleton rows={4} /> : null}
      {file && !edit ? (
        <VStack gap={5}>
          <VStack gap={2}>
            <ObjectBreadcrumbs
              spaceName={file.space_name}
              spaceId={file.space_id}
              current={file.filename}
            />
            <HStack gap={2} vAlign="center">
              <Icon icon={FileIcon} size="md" color="secondary" />
              <Heading level={1}>{file.filename}</Heading>
            </HStack>
            <Provenance {...file.provenance} space_name={file.space_name} />
            <Text color="secondary" type="supporting">
              {file.media_type} · {formatBytes(file.size_bytes)}
            </Text>
          </VStack>

          {file.media_type.startsWith("image/") ? (
            // Original blob from the backend; next/image cannot optimize an authenticated API URL.
            // eslint-disable-next-line @next/next/no-img-element
            <img src={fileUrl(file.id)} alt={file.filename} style={{ maxWidth: "100%", borderRadius: "var(--radius-inner)" }} />
          ) : null}

          {file.media_type === "application/pdf" ? (
            <iframe
              title={file.filename}
              src={fileUrl(file.id)}
              style={{ width: "100%", height: "70vh", border: "1px solid var(--color-border)", borderRadius: "var(--radius-inner)" }}
            />
          ) : null}

          {file.extraction_ok === true && file.extracted_text ? (
            <VStack gap={2}>
              <Heading level={2}>Extracted text</Heading>
              <Section variant="muted" padding={4}>
                <Text as="p" type="code" style={{ whiteSpace: "pre-wrap" }}>{file.extracted_text}</Text>
              </Section>
            </VStack>
          ) : null}

          {file.extraction_ok === false ? (
            <Banner
              status="warning"
              title="Text extraction failed"
              description="The original file is stored and remains searchable by filename."
              collapsible={false}
            />
          ) : null}

          {file.extraction_ok == null ? (
            <Banner
              status="info"
              title="Text extraction in progress"
              description="The original file is stored and searchable by filename while indexing finishes."
              collapsible={false}
            />
          ) : null}

          <DeleteControl
            label="Delete file"
            onDelete={async () => {
              await api(`/v1/files/${id}`, { method: "DELETE" });
              router.push(file.space_id ? `/browse/${file.space_id}` : "/browse");
            }}
          />
        </VStack>
      ) : null}
      {file && edit ? (
        <VStack as="form" gap={4} onSubmit={save}>
          <VStack gap={1}>
            <ObjectBreadcrumbs
              spaceName={file.space_name}
              spaceId={file.space_id}
              current={file.filename}
            />
            <Heading level={1}>Rename file</Heading>
          </VStack>
          {saveError ? <Banner status="error" title={saveError} collapsible={false} /> : null}
          <TextInput label="Filename" value={filename} onChange={setFilename} isRequired hasAutoFocus />
          <HStack gap={2}>
            <Button label="Save changes" variant="primary" type="submit" isLoading={saving} />
            <Button
              label="Discard changes"
              variant="secondary"
              isDisabled={saving}
              onClick={() => { setEdit(false); setSaveError(""); setFilename(file.filename); }}
            />
          </HStack>
        </VStack>
      ) : null}
    </Shell>
  );
}
