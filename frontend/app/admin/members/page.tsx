"use client";

import { FormEvent, useEffect, useState } from "react";
import { Shell } from "@/components/Shell";
import { api } from "@/lib/api";

type Member = { id: string; userid: string; is_admin: boolean; created_at: string };

export default function TeamPage() {
  const [members, setMembers] = useState<Member[]>([]);
  const [userid, setUserid] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");

  async function reload() {
    const data = await api<{ members: Member[] }>("/v1/admin/members");
    setMembers(data.members);
  }

  useEffect(() => {
    api<{ members: Member[] }>("/v1/admin/members")
      .then((data) => setMembers(data.members))
      .catch(() => setError("Team is not available."));
  }, []);

  return (
    <Shell title="Team">
      <div className="page-head">
        <h1 className="view-title">Team</h1>
        <p className="page-lead">The people in this workspace.</p>
      </div>
      {error ? <p>{error}</p> : null}
      <div className="table-card">
        <table className="data">
          <thead><tr><th>Member</th><th>Role</th><th>Created</th><th>Password</th></tr></thead>
          <tbody>
            {members.map((member) => (
              <tr key={member.id}>
                <td>{member.userid}</td>
                <td>{member.is_admin ? "Admin" : "Member"}</td>
                <td className="muted">{new Date(member.created_at).toLocaleString()}</td>
                <td>
                  <form className="row" onSubmit={async (e) => {
                    e.preventDefault();
                    const next = new FormData(e.currentTarget).get("password") as string;
                    await api(`/v1/admin/members/${member.id}/password`, { method: "POST", body: JSON.stringify({ password: next }) });
                    e.currentTarget.reset();
                  }}>
                    <label className="field-label" htmlFor={`pw-${member.id}`}>Set password</label>
                    <input id={`pw-${member.id}`} name="password" type="password" />
                    <button className="btn-secondary" type="submit">Set password</button>
                  </form>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <form className="stack" onSubmit={async (e: FormEvent) => {
        e.preventDefault();
        await api("/v1/admin/members", { method: "POST", body: JSON.stringify({ userid, password }) });
        setUserid("");
        setPassword("");
        await reload();
      }}>
        <h2>Add member</h2>
        <label className="field-label" htmlFor="new-userid">User id</label>
        <input id="new-userid" type="text" value={userid} onChange={(e) => setUserid(e.target.value)} />
        <label className="field-label" htmlFor="new-password">Password</label>
        <input id="new-password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} />
        <button className="btn" type="submit">Add member</button>
      </form>
    </Shell>
  );
}
