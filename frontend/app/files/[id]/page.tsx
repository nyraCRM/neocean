"use client";

import { Button } from "@astryxdesign/core/Button";
import { Heading } from "@astryxdesign/core/Heading";
import { HStack } from "@astryxdesign/core/HStack";
import { Link } from "@astryxdesign/core/Link";
import { Text } from "@astryxdesign/core/Text";
import { TextInput } from "@astryxdesign/core/TextInput";
import { VStack } from "@astryxdesign/core/VStack";
import { useParams, useRouter } from "next/navigation";
import { FormEvent, useEffect, useState } from "react";
import { DeleteControl, Provenance } from "@/components/ObjectChrome";
import { Shell } from "@/components/Shell";
import { api, fileUrl } from "@/lib/api";

type FileView = {
  id: string;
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
  const [saveError, setSaveError] = useState("");

  useEffect(() => {
    api<FileView>(`/v1/files/${id}`)
      .then((f) => { setFile(f); setFilename(f.filename); })
      .catch(() => setError("This object is not available."));
  }, [id]);

  async function save(event: FormEvent) {
    event.preventDefault();
    try {
      const next = await api<FileView>(`/v1/files/${id}`, { method: "PATCH", body: JSON.stringify({ filename }) });
      setFile(next);
      setEdit(false);
    } catch {
      setSaveError("Save failed. The draft stays on this page.");
    }
  }

  return (
    <Shell title="File" action={!edit && file ? <Button label="Edit file metadata" variant="primary" onClick={() => setEdit(true)} /> : null}>
      {error ? <Text as="p">{error}</Text> : null}
      {file && !edit ? (
        <VStack gap={4}>
          <Text color="secondary" as="p"><Link href="/browse">Browse</Link> / {file.space_name}</Text>
          <Heading level={1}>{file.filename}</Heading>
          <Provenance {...file.provenance} space_name={file.space_name} />
          <Text color="secondary" as="p">{file.media_type} · {file.size_bytes} bytes</Text>
          <Link href={fileUrl(file.id)}>Download original</Link>
          {file.media_type.startsWith("image/") ? (
            // Original blob from the backend; next/image cannot optimize an authenticated API URL.
            // eslint-disable-next-line @next/next/no-img-element
            <img src={fileUrl(file.id)} alt={file.filename} />
          ) : null}
          {file.media_type === "application/pdf" ? <iframe title={file.filename} src={fileUrl(file.id)} /> : null}
          {file.extraction_ok === true ? <Text as="p" type="code">{file.extracted_text}</Text> : null}
          {file.extraction_ok === false ? <Text as="p">Text extraction failed. The file is stored and searchable by filename.</Text> : null}
          {file.extraction_ok == null ? <Text as="p">Text extraction is still running. The file is stored and searchable by filename.</Text> : null}
          <DeleteControl onDelete={async () => { await api(`/v1/files/${id}`, { method: "DELETE" }); router.push("/browse"); }} />
        </VStack>
      ) : null}
      {file && edit ? (
        <VStack as="form" gap={3} onSubmit={save}>
          <Heading level={1}>Edit file metadata</Heading>
          <TextInput label="Filename" value={filename} onChange={setFilename} />
          <HStack gap={2}>
            <Button label="Save changes" variant="primary" type="submit" />
            <Button label="Discard changes" variant="secondary" onClick={() => { setEdit(false); setFilename(file.filename); }} />
          </HStack>
          {saveError ? <Text as="p">{saveError}</Text> : null}
        </VStack>
      ) : null}
    </Shell>
  );
}
