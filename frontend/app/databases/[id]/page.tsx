"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { FormEvent, useEffect, useState } from "react";
import { DeleteControl, Provenance } from "@/components/ObjectChrome";
import { Shell } from "@/components/Shell";
import { api } from "@/lib/api";

type Db = {
  id: string;
  space_name: string;
  title: string;
  properties: { id: string; name: string; type: string }[];
  parent_path: string[];
  records?: { id: string; title: string; properties: Record<string, unknown> }[];
  provenance: { actor_type: string; actor_name: string; updated_at: string };
};

export default function DatabasePage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [db, setDb] = useState<Db | null>(null);
  const [error, setError] = useState("");
  const [title, setTitle] = useState("");

  useEffect(() => {
    api<Db>(`/v1/databases/${id}?include_records=true`)
      .then((d) => { setDb(d); setTitle(""); })
      .catch(() => setError("This object is not available."));
  }, [id]);

  async function addRecord(event: FormEvent) {
    event.preventDefault();
    if (!title.trim() || !db) return;
    await api(`/v1/databases/${id}/records`, { method: "POST", body: JSON.stringify({ properties: { title: title.trim() } }) });
    const next = await api<Db>(`/v1/databases/${id}?include_records=true`);
    setDb(next);
    setTitle("");
  }

  return (
    <Shell title="Table">
      {error ? <p>{error}</p> : null}
      {db ? (
        <>
          <p className="crumbs">
            <Link href="/browse">Browse</Link>
            {db.parent_path.length ? ` / ${db.parent_path.join(" / ")}` : ""}
          </p>
          <h1 className="view-title">{db.title}</h1>
          <Provenance {...db.provenance} space_name={db.space_name} />
          <div className="table-card">
          <table className="data">
            <thead>
              <tr>{db.properties.map((p) => <th key={p.id}>{p.name}</th>)}</tr>
            </thead>
            <tbody>
              {(db.records || []).map((rec) => (
                <tr key={rec.id}>
                  {db.properties.map((p, i) => (
                    <td key={p.id}>
                      {i === 0 ? <Link href={`/records/${rec.id}`}>{String(rec.properties[p.id] ?? rec.title)}</Link> : String(rec.properties[p.id] ?? "")}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          </div>
          <form className="stack" onSubmit={addRecord} style={{ marginTop: 24 }}>
            <label className="field-label" htmlFor="new-title">Title</label>
            <input id="new-title" type="text" value={title} onChange={(e) => setTitle(e.target.value)} />
            <button className="btn" type="submit">Create record</button>
          </form>
          <DeleteControl onDelete={async () => { await api(`/v1/databases/${id}`, { method: "DELETE" }); router.push("/browse"); }} />
        </>
      ) : null}
    </Shell>
  );
}
