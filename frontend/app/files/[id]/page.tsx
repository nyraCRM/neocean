"use client";

import Link from "next/link";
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
    <Shell title="File" action={!edit && file ? <button className="btn" type="button" onClick={() => setEdit(true)}>Edit file metadata</button> : null}>
      {error ? <p>{error}</p> : null}
      {file && !edit ? (
        <>
          <p className="crumbs"><Link href="/browse">Browse</Link> / {file.space_name}</p>
          <h1 className="view-title">{file.filename}</h1>
          <Provenance {...file.provenance} space_name={file.space_name} />
          <p className="muted">{file.media_type} · {file.size_bytes} bytes</p>
          <p><a href={fileUrl(file.id)}>Download original</a></p>
          {file.media_type.startsWith("image/") ? (
            // Original blob from the backend; next/image cannot optimize an authenticated API URL.
            // eslint-disable-next-line @next/next/no-img-element
            <img src={fileUrl(file.id)} alt={file.filename} style={{ maxWidth: "100%" }} />
          ) : null}
          {file.media_type === "application/pdf" ? <iframe title={file.filename} src={fileUrl(file.id)} style={{ width: "100%", height: 480, border: "1px solid var(--hair)" }} /> : null}
          {file.extraction_ok === true ? <pre className="markdown">{file.extracted_text}</pre> : null}
          {file.extraction_ok === false ? <p>Text extraction failed. The file is stored and searchable by filename.</p> : null}
          {file.extraction_ok == null ? <p>Text extraction is still running. The file is stored and searchable by filename.</p> : null}
          <DeleteControl onDelete={async () => { await api(`/v1/files/${id}`, { method: "DELETE" }); router.push("/browse"); }} />
        </>
      ) : null}
      {file && edit ? (
        <form className="stack" onSubmit={save}>
          <h1 className="view-title">Edit file metadata</h1>
          <label className="field-label" htmlFor="filename">Filename</label>
          <input id="filename" type="text" value={filename} onChange={(e) => setFilename(e.target.value)} />
          <div className="row">
            <button className="btn" type="submit">Save changes</button>
            <button className="btn-secondary" type="button" onClick={() => { setEdit(false); setFilename(file.filename); }}>Discard changes</button>
          </div>
          {saveError ? <p className="error">{saveError}</p> : null}
        </form>
      ) : null}
    </Shell>
  );
}
