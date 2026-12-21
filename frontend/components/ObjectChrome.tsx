"use client";

import { useState } from "react";

export function Provenance({
  actor_type,
  actor_name,
  updated_at,
  space_name,
}: {
  actor_type: string;
  actor_name: string;
  updated_at: string;
  space_name: string;
}) {
  return (
    <p className="muted">
      {space_name} · {actor_type} {actor_name} · {new Date(updated_at).toLocaleString()}
    </p>
  );
}

export function DeleteControl({ onDelete }: { onDelete: () => Promise<void> }) {
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState("");
  return (
    <div>
      <button
        className="btn-secondary"
        type="button"
        onClick={async () => {
          if (!confirm) {
            setConfirm(true);
            return;
          }
          try {
            await onDelete();
          } catch {
            setError("Delete failed.");
          }
        }}
      >
        {confirm ? "Confirm delete" : "Delete this object"}
      </button>
      {error ? <p className="error">{error}</p> : null}
    </div>
  );
}
