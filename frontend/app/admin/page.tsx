"use client";

import { FormEvent, useEffect, useState } from "react";
import { Shell } from "@/components/Shell";
import { api, Space } from "@/lib/api";

export default function SpacesSettingsPage() {
  const [spaces, setSpaces] = useState<Space[]>([]);
  const [spaceName, setSpaceName] = useState("");
  const [error, setError] = useState("");

  async function reload() {
    const data = await api<{ spaces: Space[] }>("/v1/spaces");
    setSpaces(data.spaces);
  }

  useEffect(() => {
    api<{ spaces: Space[] }>("/v1/spaces")
      .then((data) => setSpaces(data.spaces))
      .catch(() => setError("Settings are not available."));
  }, []);

  return (
    <Shell title="Spaces">
      <div className="page-head">
        <h1 className="view-title">Spaces</h1>
        <p className="page-lead">Spaces are the retrieval boundary for agent keys.</p>
      </div>
      {error ? <p>{error}</p> : null}
      <div className="table-card">
        <table className="data">
          <thead><tr><th>Space</th><th>Pages</th><th>Tables</th><th>Files</th><th></th></tr></thead>
          <tbody>
            {spaces.map((space) => (
              <tr key={space.id}>
                <td>{space.name || "Untitled space"}</td>
                <td>{space.page_count}</td>
                <td>{space.database_count}</td>
                <td>{space.file_count}</td>
                <td>
                  <form className="row" onSubmit={async (e) => {
                    e.preventDefault();
                    const name = String(new FormData(e.currentTarget).get("name") || "").trim();
                    if (!name) return;
                    await api(`/v1/admin/spaces/${space.id}`, { method: "PATCH", body: JSON.stringify({ name }) });
                    await reload();
                  }}>
                    <label className="field-label" htmlFor={`rename-${space.id}`}>Rename</label>
                    <input id={`rename-${space.id}`} name="name" type="text" defaultValue={space.name} />
                    <button className="btn-secondary" type="submit">Save name</button>
                  </form>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <form className="stack" onSubmit={async (e: FormEvent) => {
        e.preventDefault();
        await api("/v1/admin/spaces", { method: "POST", body: JSON.stringify({ name: spaceName }) });
        setSpaceName("");
        await reload();
      }}>
        <label className="field-label" htmlFor="space-name">Space name</label>
        <input id="space-name" type="text" value={spaceName} onChange={(e) => setSpaceName(e.target.value)} />
        <button className="btn" type="submit">Create space</button>
      </form>
    </Shell>
  );
}
