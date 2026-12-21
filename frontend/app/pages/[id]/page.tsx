"use client";

import Link from "next/link";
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
      action={!edit && page ? <button className="btn" type="button" onClick={() => setEdit(true)}>Edit this page</button> : null}
    >
      {error ? <p>{error}</p> : null}
      {page && !edit ? (
        <>
          <p className="crumbs">
            <Link href="/browse">Browse</Link>
            {page.parent_path.length ? ` / ${page.parent_path.join(" / ")}` : ""}
          </p>
          <h1 className="view-title">{page.title}</h1>
          <Provenance {...page.provenance} space_name={page.space_name} />
          <Markdown source={page.body} />
          <h2>Child pages and tables</h2>
          <ul>
            {page.children.map((child) => (
              <li key={child.id}><Link href={objectHref(child.object_type, child.id)}>{child.object_type} · {child.title}</Link></li>
            ))}
          </ul>
          <DeleteControl onDelete={async () => { await api(`/v1/pages/${id}`, { method: "DELETE" }); router.push("/browse"); }} />
        </>
      ) : null}
      {page && edit ? (
        <form className="stack" onSubmit={save}>
          <h1 className="view-title">Edit this page</h1>
          <label className="field-label" htmlFor="title">Title</label>
          <input id="title" type="text" value={title} onChange={(e) => setTitle(e.target.value)} />
          <label className="field-label" htmlFor="body">Markdown</label>
          <textarea id="body" value={body} onChange={(e) => setBody(e.target.value)} />
          <div className="row">
            <button className="btn" type="submit">Save changes</button>
            <button className="btn-secondary" type="button" onClick={() => { setEdit(false); setTitle(page.title); setBody(page.body); }}>Discard changes</button>
          </div>
          {saveError ? <p className="error">{saveError}</p> : null}
        </form>
      ) : null}
    </Shell>
  );
}
