"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { FormEvent, useEffect, useState } from "react";
import { Shell } from "@/components/Shell";
import { api, objectHref } from "@/lib/api";

type Node = { object_type: string; id: string; title: string; children: Node[] };

export default function SpaceBrowsePage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [data, setData] = useState<{ space: { name: string }; tree: Node[]; files: { id: string; filename: string }[] } | null>(null);
  const [error, setError] = useState("");
  const [pageTitle, setPageTitle] = useState("");
  const [tableTitle, setTableTitle] = useState("");
  useEffect(() => {
    api<typeof data>(`/v1/spaces/${id}/tree`).then(setData).catch(() => setError("This object is not available."));
  }, [id]);

  async function createPage(event: FormEvent) {
    event.preventDefault();
    const page = await api<{ id: string }>("/v1/pages", {
      method: "POST",
      body: JSON.stringify({ space_id: id, parent: { kind: "space", id }, title: pageTitle, body: "" }),
    });
    router.push(`/pages/${page.id}`);
  }

  async function createTable(event: FormEvent) {
    event.preventDefault();
    const db = await api<{ id: string }>("/v1/databases", {
      method: "POST",
      body: JSON.stringify({ space_id: id, parent: { kind: "space", id }, title: tableTitle }),
    });
    router.push(`/databases/${db.id}`);
  }

  async function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    form.set("space_id", id);
    const file = await api<{ id: string }>("/v1/files", { method: "POST", body: form });
    router.push(`/files/${file.id}`);
  }

  return (
    <Shell title="Browse">
      {error ? <p>{error}</p> : null}
      {data ? (
        <>
          <p className="crumbs"><Link href="/browse">Browse</Link> / {data.space.name}</p>
          <div className="page-head">
            <h1 className="view-title">{data.space.name}</h1>
            <p className="page-lead">Pages and tables in this space, then files.</p>
          </div>
          <Tree nodes={data.tree} />
          <h2>Files</h2>
          <ul>
            {data.files.map((file) => (
              <li key={file.id}><Link href={`/files/${file.id}`}>{file.filename}</Link></li>
            ))}
          </ul>
          <form className="stack" onSubmit={createPage}>
            <label className="field-label" htmlFor="page-title">Page title</label>
            <input id="page-title" type="text" value={pageTitle} onChange={(e) => setPageTitle(e.target.value)} />
            <button className="btn-secondary" type="submit">Create page</button>
          </form>
          <form className="stack" onSubmit={createTable}>
            <label className="field-label" htmlFor="table-title">Table title</label>
            <input id="table-title" type="text" value={tableTitle} onChange={(e) => setTableTitle(e.target.value)} />
            <button className="btn-secondary" type="submit">Create table</button>
          </form>
          <form className="stack" onSubmit={upload}>
            <label className="field-label" htmlFor="file">File</label>
            <input id="file" name="file" type="file" />
            <button className="btn-secondary" type="submit">Upload file</button>
          </form>
        </>
      ) : null}
    </Shell>
  );
}

function Tree({ nodes }: { nodes: Node[] }) {
  return (
    <ul className="tree">
      {nodes.map((node) => <TreeItem key={node.id} node={node} />)}
    </ul>
  );
}

function TreeItem({ node }: { node: Node }) {
  const [open, setOpen] = useState(true);
  return (
    <li>
      {node.children.length ? (
        <button
          className="disclose"
          type="button"
          aria-expanded={open}
          aria-label={open ? `Collapse ${node.title}` : `Expand ${node.title}`}
          onClick={() => setOpen(!open)}
        >
          {open ? "▾" : "▸"}
        </button>
      ) : null}
      <Link href={objectHref(node.object_type, node.id)}>{node.object_type} · {node.title}</Link>
      {open && node.children.length ? <Tree nodes={node.children} /> : null}
    </li>
  );
}
