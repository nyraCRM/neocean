"use client";

import { Button } from "@astryxdesign/core/Button";
import { Text } from "@astryxdesign/core/Text";
import { VStack } from "@astryxdesign/core/VStack";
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
    <Text color="secondary" as="p">
      {space_name} · {actor_type} {actor_name} · {new Date(updated_at).toLocaleString()}
    </Text>
  );
}

export function DeleteControl({ onDelete }: { onDelete: () => Promise<void> }) {
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState("");
  return (
    <VStack gap={2}>
      <Button
        label={confirm ? "Confirm delete" : "Delete this object"}
        variant="secondary"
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
      />
      {error ? <Text as="p">{error}</Text> : null}
    </VStack>
  );
}
