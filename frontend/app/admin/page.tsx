"use client";

import { FormEvent, useEffect, useState } from "react";
import { Shell } from "@/components/Shell";
import { api, Space } from "@/lib/api";

type Member = { id: string; userid: string; is_admin: boolean; created_at: string };
type Key = {
  id: string;
  name: string;
  prefix: string;
  can_read: boolean;
  can_write: boolean;
  can_delete: boolean;
  space_ids: string[];
  revoked_at: string | null;
};

export default function AdminPage() {
  const [spaces, setSpaces] = useState<Space[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [keys, setKeys] = useState<Key[]>([]);
  const [provider, setProvider] = useState("deepinfra");
  const [spaceName, setSpaceName] = useState("");
  const [userid, setUserid] = useState("");
  const [password, setPassword] = useState("");
  const [keyName, setKeyName] = useState("");
  const [keySpaces, setKeySpaces] = useState<string[]>([]);
  const [grants, setGrants] = useState({ can_read: true, can_write: false, can_delete: false });
  const [secret, setSecret] = useState("");
  const [error, setError] = useState("");
  const [revokeId, setRevokeId] = useState("");

  async function reload() {
    const [s, m, k, r] = await Promise.all([
      api<{ spaces: Space[] }>("/v1/spaces"),
      api<{ members: Member[] }>("/v1/admin/members"),
      api<{ keys: Key[] }>("/v1/admin/keys"),
      api<{ provider: string }>("/v1/admin/rewrite"),
    ]);
    setSpaces(s.spaces);
    setMembers(m.members);
    setKeys(k.keys);
    setProvider(r.provider);
  }

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [s, m, k, r] = await Promise.all([
          api<{ spaces: Space[] }>("/v1/spaces"),
          api<{ members: Member[] }>("/v1/admin/members"),
          api<{ keys: Key[] }>("/v1/admin/keys"),
          api<{ provider: string }>("/v1/admin/rewrite"),
        ]);
        if (cancelled) return;
        setSpaces(s.spaces);
        setMembers(m.members);
        setKeys(k.keys);
        setProvider(r.provider);
      } catch {
        if (!cancelled) setError("Admin is not available.");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <Shell title="Admin">
      <h1 className="view-title">Admin</h1>
      {error ? <p>{error}</p> : null}

      <h2>Spaces</h2>
      <ul>{spaces.map((s) => <li key={s.id}>{s.name}</li>)}</ul>
      <form className="stack" onSubmit={async (e: FormEvent) => {
        e.preventDefault();
        await api("/v1/admin/spaces", { method: "POST", body: JSON.stringify({ name: spaceName }) });
        setSpaceName("");
        await reload();
      }}>
        <label className="field-label" htmlFor="space-name">Space name</label>
        <input id="space-name" type="text" value={spaceName} onChange={(e) => setSpaceName(e.target.value)} />
        <button className="btn-secondary" type="submit">Create space</button>
      </form>

      <h2>Members</h2>
      <ul>{members.map((m) => (
        <li key={m.id}>
          {m.userid} · {new Date(m.created_at).toLocaleString()}
          <form className="row" onSubmit={async (e) => {
            e.preventDefault();
            const next = new FormData(e.currentTarget).get("password") as string;
            await api(`/v1/admin/members/${m.id}/password`, { method: "POST", body: JSON.stringify({ password: next }) });
            e.currentTarget.reset();
          }}>
            <label className="field-label" htmlFor={`pw-${m.id}`}>Set password</label>
            <input id={`pw-${m.id}`} name="password" type="password" />
            <button className="btn-secondary" type="submit">Set password</button>
          </form>
        </li>
      ))}</ul>
      <form className="stack" onSubmit={async (e) => {
        e.preventDefault();
        await api("/v1/admin/members", { method: "POST", body: JSON.stringify({ userid, password }) });
        setUserid("");
        setPassword("");
        await reload();
      }}>
        <label className="field-label" htmlFor="new-userid">User id</label>
        <input id="new-userid" type="text" value={userid} onChange={(e) => setUserid(e.target.value)} />
        <label className="field-label" htmlFor="new-password">Password</label>
        <input id="new-password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} />
        <button className="btn-secondary" type="submit">Add member</button>
      </form>

      <h2>Agent keys</h2>
      {secret ? <p>Copy this secret now. It is not shown again. <code>{secret}</code></p> : null}
      <ul>{keys.map((k) => (
        <li key={k.id}>
          {k.name} · <code>{k.prefix}</code>
          {k.revoked_at ? ` · revoked ${new Date(k.revoked_at).toLocaleString()}` : null}
          <div className="row">
            {(["can_read", "can_write", "can_delete"] as const).map((grant) => (
              <label key={grant}>
                <input
                  type="checkbox"
                  checked={k[grant]}
                  disabled={Boolean(k.revoked_at)}
                  onChange={async (e) => {
                    await api(`/v1/admin/keys/${k.id}`, { method: "PATCH", body: JSON.stringify({ [grant]: e.target.checked }) });
                    await reload();
                  }}
                />
                {grant === "can_read" ? "Read" : grant === "can_write" ? "Write" : "Delete"}
              </label>
            ))}
            {!k.revoked_at ? (
              <button className="btn-secondary" type="button" onClick={async () => {
                if (revokeId !== k.id) {
                  setRevokeId(k.id);
                  return;
                }
                await api(`/v1/admin/keys/${k.id}/revoke`, { method: "POST" });
                setRevokeId("");
                await reload();
              }}>{revokeId === k.id ? "Confirm revoke" : "Revoke key"}</button>
            ) : null}
          </div>
        </li>
      ))}</ul>
      <form className="stack" onSubmit={async (e) => {
        e.preventDefault();
        const created = await api<{ secret: string }>("/v1/admin/keys", {
          method: "POST",
          body: JSON.stringify({ name: keyName, space_ids: keySpaces, ...grants }),
        });
        setSecret(created.secret);
        setKeyName("");
        await reload();
      }}>
        <label className="field-label" htmlFor="key-name">Key name</label>
        <input id="key-name" type="text" value={keyName} onChange={(e) => setKeyName(e.target.value)} />
        <fieldset>
          <legend>Spaces</legend>
          {spaces.map((s) => (
            <label key={s.id}>
              <input
                type="checkbox"
                checked={keySpaces.includes(s.id)}
                onChange={(e) => setKeySpaces(e.target.checked ? [...keySpaces, s.id] : keySpaces.filter((id) => id !== s.id))}
              />
              {s.name}
            </label>
          ))}
        </fieldset>
        <label><input type="checkbox" checked={grants.can_read} onChange={(e) => setGrants({ ...grants, can_read: e.target.checked })} /> Read</label>
        <label><input type="checkbox" checked={grants.can_write} onChange={(e) => setGrants({ ...grants, can_write: e.target.checked })} /> Write</label>
        <label><input type="checkbox" checked={grants.can_delete} onChange={(e) => setGrants({ ...grants, can_delete: e.target.checked })} /> Delete</label>
        <button className="btn" type="submit">Create key</button>
      </form>

      <h2>Rewrite model</h2>
      <form className="stack" onSubmit={async (e) => {
        e.preventDefault();
        await api("/v1/admin/rewrite", { method: "PUT", body: JSON.stringify({ provider }) });
      }}>
        <label><input type="radio" name="provider" checked={provider === "deepinfra"} onChange={() => setProvider("deepinfra")} /> DeepInfra Qwen/Qwen3.5-9B</label>
        <label><input type="radio" name="provider" checked={provider === "groq"} onChange={() => setProvider("groq")} /> Groq openai/gpt-oss-20b</label>
        <p className="muted">If rewrite fails, search uses the original prompt.</p>
        <button className="btn-secondary" type="submit">Save rewrite model</button>
      </form>
    </Shell>
  );
}
