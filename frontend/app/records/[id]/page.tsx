"use client";

import Link from "next/link";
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
    <Shell title="Record" action={!edit && rec ? <button className="btn" type="button" onClick={() => setEdit(true)}>Edit this record</button> : null}>
      {error ? <p>{error}</p> : null}
      {rec && !edit ? (
        <>
          <p className="crumbs">
            <Link href="/browse">Browse</Link>
            {rec.parent_path.length ? ` / ${rec.parent_path.join(" / ")}` : ""}
          </p>
          <h1 className="view-title">{rec.title}</h1>
          <Provenance {...rec.provenance} space_name={rec.space_name} />
          <dl className="props">
            {rec.schema.map((prop) => (
              <div key={prop.id} style={{ display: "contents" }}>
                <dt>{prop.name}</dt>
                <dd>{String(rec.properties[prop.id] ?? "")}</dd>
              </div>
            ))}
          </dl>
          <h2>Attachments</h2>
          <ul>{rec.attachments.map((f) => <li key={f.id}><Link href={`/files/${f.id}`}>{f.filename}</Link></li>)}</ul>
          <h2>Child pages and tables</h2>
          <ul>{rec.children.map((c) => <li key={c.id}><Link href={objectHref(c.object_type, c.id)}>{c.object_type} · {c.title}</Link></li>)}</ul>
          <DeleteControl onDelete={async () => { await api(`/v1/records/${id}`, { method: "DELETE" }); router.push("/browse"); }} />
        </>
      ) : null}
      {rec && edit ? (
        <form className="stack" onSubmit={save}>
          <h1 className="view-title">Edit this record</h1>
          {rec.schema.map((prop) => (
            <div key={prop.id}>
              <label className="field-label" htmlFor={prop.id}>{prop.name}</label>
              {field(prop, draft[prop.id], (v) => setDraft({ ...draft, [prop.id]: v }))}
            </div>
          ))}
          <div className="row">
            <button className="btn" type="submit">Save changes</button>
            <button className="btn-secondary" type="button" onClick={() => { setEdit(false); setDraft(rec.properties); }}>Discard changes</button>
          </div>
          {saveError ? <p className="error">{saveError}</p> : null}
        </form>
      ) : null}
    </Shell>
  );
}

function field(prop: { id: string; type: string; options?: string[] }, value: unknown, onChange: (v: unknown) => void) {
  if (prop.type === "checkbox") {
    return <input id={prop.id} type="checkbox" checked={Boolean(value)} onChange={(e) => onChange(e.target.checked)} />;
  }
  if (prop.type === "select") {
    return (
      <select id={prop.id} value={String(value ?? "")} onChange={(e) => onChange(e.target.value)}>
        <option value=""></option>
        {(prop.options || []).map((o) => <option key={o}>{o}</option>)}
      </select>
    );
  }
  const type = prop.type === "number" ? "number" : prop.type === "date" ? "date" : prop.type === "url" ? "url" : "text";
  return <input id={prop.id} type={type} value={String(value ?? "")} onChange={(e) => onChange(prop.type === "number" ? Number(e.target.value) : e.target.value)} />;
}
