"use client";

import { Button } from "@astryxdesign/core/Button";
import { Heading } from "@astryxdesign/core/Heading";
import { Link } from "@astryxdesign/core/Link";
import { Table } from "@astryxdesign/core/Table";
import { Text } from "@astryxdesign/core/Text";
import { TextInput } from "@astryxdesign/core/TextInput";
import { VStack } from "@astryxdesign/core/VStack";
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
      {error ? <Text as="p">{error}</Text> : null}
      {db ? (
        <VStack gap={4}>
          <Text color="secondary" as="p">
            <Link href="/browse">Browse</Link>
            {db.parent_path.length ? ` / ${db.parent_path.join(" / ")}` : ""}
          </Text>
          <Heading level={1}>{db.title}</Heading>
          <Provenance {...db.provenance} space_name={db.space_name} />
          <Table
            data={(db.records || []).map((rec) => ({ id: rec.id, title: rec.title, ...rec.properties }))}
            idKey="id"
            hasHover
            columns={db.properties.map((p, i) => ({
              key: p.id,
              header: p.name,
              renderCell: (rec: Record<string, unknown>) => i === 0
                ? <Link href={`/records/${String(rec.id)}`}>{String(rec[p.id] ?? rec.title)}</Link>
                : String(rec[p.id] ?? ""),
            }))}
          />
          <VStack as="form" gap={3} maxWidth={640} onSubmit={addRecord}>
            <TextInput label="Title" value={title} onChange={setTitle} />
            <Button label="Create record" variant="primary" type="submit" />
          </VStack>
          <DeleteControl onDelete={async () => { await api(`/v1/databases/${id}`, { method: "DELETE" }); router.push("/browse"); }} />
        </VStack>
      ) : null}
    </Shell>
  );
}
