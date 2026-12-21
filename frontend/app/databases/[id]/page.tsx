"use client";

import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { EmptyState } from "@astryxdesign/core/EmptyState";
import { Heading } from "@astryxdesign/core/Heading";
import { HStack } from "@astryxdesign/core/HStack";
import { Icon } from "@astryxdesign/core/Icon";
import { Link } from "@astryxdesign/core/Link";
import { Table } from "@astryxdesign/core/Table";
import { TextInput } from "@astryxdesign/core/TextInput";
import { VStack } from "@astryxdesign/core/VStack";
import { useParams, useRouter } from "next/navigation";
import { FormEvent, useEffect, useState } from "react";
import { PlusIcon, RecordIcon, TableIcon } from "@/components/Icons";
import { ContentSkeleton, DeleteControl, ObjectBreadcrumbs, Provenance } from "@/components/ObjectChrome";
import { Shell } from "@/components/Shell";
import { api } from "@/lib/api";

type Db = {
  id: string;
  space_id?: string;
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
  const [adding, setAdding] = useState(false);
  const [addError, setAddError] = useState("");

  useEffect(() => {
    api<Db>(`/v1/databases/${id}?include_records=true`)
      .then((d) => { setDb(d); setTitle(""); })
      .catch(() => setError("This object is not available."));
  }, [id]);

  async function addRecord(event: FormEvent) {
    event.preventDefault();
    if (!title.trim() || !db) return;
    setAdding(true);
    setAddError("");
    try {
      await api(`/v1/databases/${id}/records`, { method: "POST", body: JSON.stringify({ properties: { title: title.trim() } }) });
      const next = await api<Db>(`/v1/databases/${id}?include_records=true`);
      setDb(next);
      setTitle("");
    } catch {
      setAddError("Could not create record. Try again.");
    } finally {
      setAdding(false);
    }
  }

  return (
    <Shell title="Table">
      {error ? <Banner status="error" title={error} collapsible={false} /> : null}
      {!error && !db ? <ContentSkeleton rows={5} /> : null}
      {db ? (
        <VStack gap={5}>
          <VStack gap={2}>
            <ObjectBreadcrumbs
              spaceName={db.space_name}
              spaceId={db.space_id}
              parentPath={db.parent_path}
              current={db.title}
            />
            <HStack gap={2} vAlign="center">
              <Icon icon={TableIcon} size="md" color="secondary" />
              <Heading level={1}>{db.title}</Heading>
            </HStack>
            <Provenance {...db.provenance} space_name={db.space_name} />
          </VStack>

          {(db.records || []).length > 0 ? (
            <Table
              data={(db.records || []).map((rec) => ({ id: rec.id, title: rec.title, ...rec.properties }))}
              idKey="id"
              hasHover
              columns={db.properties.map((p, i) => ({
                key: p.id,
                header: p.name,
                renderCell: (rec: Record<string, unknown>) =>
                  i === 0 ? (
                    <HStack gap={2} vAlign="center">
                      <Icon icon={RecordIcon} size="sm" color="secondary" />
                      <Link href={`/records/${String(rec.id)}`}>{String(rec[p.id] ?? rec.title)}</Link>
                    </HStack>
                  ) : (
                    String(rec[p.id] ?? "—")
                  ),
              }))}
            />
          ) : (
            <EmptyState
              isCompact
              icon={<Icon icon={RecordIcon} size="md" color="secondary" />}
              title="No records yet"
              description="Add the first record to this table below."
              headingLevel={2}
            />
          )}

          <VStack as="form" gap={2} onSubmit={addRecord}>
            {addError ? <Banner status="error" title={addError} collapsible={false} /> : null}
            <HStack gap={3} vAlign="end" width="100%">
              <VStack width="100%" style={{ flex: 1, minWidth: 0 }}>
                <TextInput
                  label="New record title"
                  placeholder="Add a record…"
                  value={title}
                  onChange={setTitle}
                  width="100%"
                />
              </VStack>
              <Button
                label="Create record"
                variant="primary"
                type="submit"
                icon={<Icon icon={PlusIcon} />}
                isLoading={adding}
                isDisabled={!title.trim()}
              />
            </HStack>
          </VStack>

          <DeleteControl
            label="Delete table"
            onDelete={async () => {
              await api(`/v1/databases/${id}`, { method: "DELETE" });
              router.push(db.space_id ? `/browse/${db.space_id}` : "/browse");
            }}
          />
        </VStack>
      ) : null}
    </Shell>
  );
}
