"use client";

import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { Shell } from "@/components/Shell";
import { api, Space } from "@/lib/api";

type Key = {
  id: string;
  name: string;
  prefix: string;
  can_read: boolean;
  can_write: boolean;
  can_delete: boolean;
  space_ids: string[];
  created_at: string;
  revoked_at: string | null;
};

function accessLabel(key: Key) {
  const grants = [key.can_read ? "Read" : null, key.can_write ? "Write" : null, key.can_delete ? "Delete" : null].filter(Boolean);
  return grants.length ? grants.join(" and ") : "No grants";
}

export default function KeysPage() {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [spaces, setSpaces] = useState<Space[]>([]);
  const [keys, setKeys] = useState<Key[]>([]);
  const [query, setQuery] = useState("");
  const [showRevoked, setShowRevoked] = useState(false);
  const [open, setOpen] = useState(false);
  const [keyName, setKeyName] = useState("");
  const [keySpaces, setKeySpaces] = useState<string[]>([]);
  const [grants, setGrants] = useState({ can_read: true, can_write: true, can_delete: false });
  const [secret, setSecret] = useState("");
  const [revokeId, setRevokeId] = useState("");
  const [error, setError] = useState("");

  async function reload() {
    const [s, k] = await Promise.all([
      api<{ spaces: Space[] }>("/v1/spaces"),
      api<{ keys: Key[] }>("/v1/admin/keys"),
    ]);
    setSpaces(s.spaces);
    setKeys(k.keys);
  }

  useEffect(() => {
    Promise.all([
      api<{ spaces: Space[] }>("/v1/spaces"),
      api<{ keys: Key[] }>("/v1/admin/keys"),
    ]).then(([s, k]) => {
      setSpaces(s.spaces);
      setKeys(k.keys);
    }).catch(() => setError("API keys are not available."));
  }, []);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open) {
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return keys.filter((key) => {
      if (!showRevoked && key.revoked_at) return false;
      if (showRevoked && !key.revoked_at) return false;
      if (!q) return true;
      return key.name.toLowerCase().includes(q) || key.prefix.toLowerCase().includes(q);
    });
  }, [keys, query, showRevoked]);

  const revokedCount = keys.filter((key) => key.revoked_at).length;

  async function createKey(event: FormEvent) {
    event.preventDefault();
    const created = await api<{ secret: string }>("/v1/admin/keys", {
      method: "POST",
      body: JSON.stringify({ name: keyName, space_ids: keySpaces, ...grants }),
    });
    setSecret(created.secret);
    setKeyName("");
    setOpen(false);
    await reload();
  }

  return (
    <Shell title="API Keys">
      <div className="page-head page-head-row">
        <div>
          <h1 className="view-title">API Keys</h1>
          <p className="page-lead">Create keys that let agents use MCP and the API.</p>
        </div>
        <button className="btn" type="button" onClick={() => { setKeySpaces(spaces.map((s) => s.id)); setOpen(true); }}>Create key</button>
      </div>
      {error ? <p>{error}</p> : null}
      {secret ? (
        <p className="panel">
          Copy this secret now. It is not shown again. <code>{secret}</code>{" "}
          <button className="btn-secondary" type="button" onClick={() => navigator.clipboard.writeText(secret)}>Copy secret</button>
        </p>
      ) : null}
      <input
        className="search-keys"
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Search keys…"
        aria-label="Search keys"
      />
      <div className="table-card">
        <table className="data">
          <thead>
            <tr>
              <th>API key</th>
              <th>Access</th>
              <th>Spaces</th>
              <th>Created</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {visible.map((key) => (
              <tr key={key.id}>
                <td>
                  <strong>{key.name}</strong>
                  <div className="muted mono">{key.prefix}</div>
                </td>
                <td>
                  {key.revoked_at ? accessLabel(key) : (
                    <div className="row">
                      {(["can_read", "can_write", "can_delete"] as const).map((grant) => (
                        <label key={grant}>
                          <input
                            type="checkbox"
                            checked={key[grant]}
                            onChange={async (e) => {
                              await api(`/v1/admin/keys/${key.id}`, { method: "PATCH", body: JSON.stringify({ [grant]: e.target.checked }) });
                              await reload();
                            }}
                          />
                          {grant === "can_read" ? "Read" : grant === "can_write" ? "Write" : "Delete"}
                        </label>
                      ))}
                    </div>
                  )}
                </td>
                <td>{key.space_ids.length === spaces.length ? "All spaces" : `${key.space_ids.length} spaces`}</td>
                <td className="muted">{new Date(key.created_at).toLocaleDateString()}</td>
                <td>
                  {!key.revoked_at ? (
                    <button className="btn-secondary" type="button" onClick={async () => {
                      if (revokeId !== key.id) {
                        setRevokeId(key.id);
                        return;
                      }
                      await api(`/v1/admin/keys/${key.id}/revoke`, { method: "POST" });
                      setRevokeId("");
                      await reload();
                    }}>{revokeId === key.id ? "Confirm revoke" : "Revoke key"}</button>
                  ) : <span className="muted">Revoked</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="muted table-foot">
        {visible.length} {showRevoked ? "revoked" : "active"}
        {revokedCount && !showRevoked ? (
          <> · <button className="text-btn" type="button" onClick={() => setShowRevoked(true)}>View revoked ({revokedCount})</button></>
        ) : null}
        {showRevoked ? (
          <> · <button className="text-btn" type="button" onClick={() => setShowRevoked(false)}>View active keys</button></>
        ) : null}
      </p>
      <dialog ref={dialogRef} className="dialog" aria-labelledby="create-key-title" onClose={() => setOpen(false)}>
        <form onSubmit={createKey}>
          <h2 id="create-key-title">Create API key</h2>
          <p className="page-lead">Choose where this key works and what it can do.</p>
          <label className="field-label" htmlFor="key-name">Key name</label>
          <input id="key-name" type="text" value={keyName} onChange={(e) => setKeyName(e.target.value)} required />
          <fieldset>
            <legend>Spaces</legend>
            {spaces.map((space) => (
              <label key={space.id}>
                <input
                  type="checkbox"
                  checked={keySpaces.includes(space.id)}
                  onChange={(e) => setKeySpaces(e.target.checked ? [...keySpaces, space.id] : keySpaces.filter((id) => id !== space.id))}
                />
                {space.name || "Untitled space"}
              </label>
            ))}
          </fieldset>
          <fieldset>
            <legend>Grants</legend>
            <label><input type="checkbox" checked={grants.can_read} onChange={(e) => setGrants({ ...grants, can_read: e.target.checked })} /> Read</label>
            <label><input type="checkbox" checked={grants.can_write} onChange={(e) => setGrants({ ...grants, can_write: e.target.checked })} /> Write</label>
            <label><input type="checkbox" checked={grants.can_delete} onChange={(e) => setGrants({ ...grants, can_delete: e.target.checked })} /> Delete</label>
          </fieldset>
          <div className="row">
            <button className="btn-secondary" type="button" onClick={() => setOpen(false)}>Cancel</button>
            <button className="btn" type="submit">Create key</button>
          </div>
        </form>
      </dialog>
    </Shell>
  );
}
