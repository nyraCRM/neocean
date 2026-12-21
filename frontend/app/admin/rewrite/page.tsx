"use client";

import { FormEvent, useEffect, useState } from "react";
import { Shell } from "@/components/Shell";
import { api } from "@/lib/api";

export default function RewritePage() {
  const [provider, setProvider] = useState("deepinfra");
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");

  useEffect(() => {
    api<{ provider: string }>("/v1/admin/rewrite")
      .then((d) => setProvider(d.provider))
      .catch(() => setError("Rewrite settings are not available."));
  }, []);

  async function save(event: FormEvent) {
    event.preventDefault();
    await api("/v1/admin/rewrite", { method: "PUT", body: JSON.stringify({ provider }) });
    setSaved("Rewrite model saved.");
  }

  return (
    <Shell title="Rewrite">
      <div className="page-head">
        <h1 className="view-title">Rewrite</h1>
        <p className="page-lead">The model that rewrites a search prompt before ranking.</p>
      </div>
      {error ? <p>{error}</p> : null}
      <form className="panel stack" onSubmit={save}>
        <label><input type="radio" name="provider" checked={provider === "deepinfra"} onChange={() => setProvider("deepinfra")} /> DeepInfra Qwen/Qwen3.5-9B</label>
        <label><input type="radio" name="provider" checked={provider === "groq"} onChange={() => setProvider("groq")} /> Groq openai/gpt-oss-20b</label>
        <p className="muted">If rewrite fails, search uses the original prompt.</p>
        <button className="btn" type="submit">Save rewrite model</button>
        {saved ? <p className="muted" role="status">{saved}</p> : null}
      </form>
    </Shell>
  );
}
