"use client";

import { Badge } from "@astryxdesign/core/Badge";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { CheckboxInput } from "@astryxdesign/core/CheckboxInput";
import { DateInput } from "@astryxdesign/core/DateInput";
import { EmptyState } from "@astryxdesign/core/EmptyState";
import { Heading } from "@astryxdesign/core/Heading";
import { HStack } from "@astryxdesign/core/HStack";
import { Icon } from "@astryxdesign/core/Icon";
import { NumberInput } from "@astryxdesign/core/NumberInput";
import { Selector } from "@astryxdesign/core/Selector";
import { pixel, proportional, Table } from "@astryxdesign/core/Table";
import { Text } from "@astryxdesign/core/Text";
import { TextInput } from "@astryxdesign/core/TextInput";
import { VStack } from "@astryxdesign/core/VStack";
import { useParams, useRouter } from "next/navigation";
import { FormEvent, KeyboardEvent, useEffect, useMemo, useRef, useState } from "react";
import { CogIcon, PlusIcon, RecordIcon, TableIcon } from "@/components/Icons";
import { ContentSkeleton, DeleteControl, ObjectBreadcrumbs, Provenance } from "@/components/ObjectChrome";
import { Shell } from "@/components/Shell";
import { SpaceDatabaseOption, TableConfiguratorDialog } from "@/components/TableConfiguratorDialog";
import { api } from "@/lib/api";
import {
  filterAndSortRecords,
  PropertyDef,
  propertyTypeLabel,
  TableRecord,
} from "@/lib/table-schema";

type Db = {
  id: string;
  space_id: string;
  space_name: string;
  title: string;
  properties: PropertyDef[];
  parent_path: string[];
  records?: TableRecord[];
  provenance: { actor_type: string; actor_name: string; updated_at: string };
};

type RelatedRecordOption = { id: string; title: string };

export default function DatabasePage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [db, setDb] = useState<Db | null>(null);
  const [spaceDatabases, setSpaceDatabases] = useState<SpaceDatabaseOption[]>([]);
  const [relationRecords, setRelationRecords] = useState<Record<string, RelatedRecordOption[]>>({});
  const [error, setError] = useState("");
  const [cellError, setCellError] = useState("");
  const [newRowTitle, setNewRowTitle] = useState("");
  const [adding, setAdding] = useState(false);
  const [addError, setAddError] = useState("");
  const [configOpen, setConfigOpen] = useState(false);
  const [configKey, setConfigKey] = useState(0);
  const [filterQuery, setFilterQuery] = useState("");
  const [sortKey, setSortKey] = useState("title");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");

  useEffect(() => {
    api<Db>(`/v1/databases/${id}?include_records=true`)
      .then((d) => {
        setDb(d);
        setNewRowTitle("");
      })
      .catch(() => setError("This object is not available."));
  }, [id]);

  // Load sibling databases in the same space for relation column configuration.
  useEffect(() => {
    if (!db?.space_id) return;
    let cancelled = false;
    api<{ databases: { id: string; title: string }[] }>(`/v1/databases?space_id=${db.space_id}`)
      .then((res) => {
        if (!cancelled) {
          setSpaceDatabases(res.databases.filter((item) => item.id !== db.id));
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [db?.space_id, db?.id]);

  // Load records for any relation columns so cells display readable titles.
  const relationTargets = useMemo(() => {
    if (!db) return [];
    const ids = new Set<string>();
    for (const prop of db.properties) {
      if (prop.type === "relation" && prop.target_database_id) {
        ids.add(prop.target_database_id);
      }
    }
    return [...ids];
  }, [db]);

  useEffect(() => {
    if (!relationTargets.length) return;
    let cancelled = false;
    Promise.all(
      relationTargets.map(async (targetId) => {
        const target = await api<{ records?: { id: string; title: string }[] }>(
          `/v1/databases/${targetId}?include_records=true`,
        );
        return [targetId, (target.records ?? []).map((r) => ({ id: r.id, title: r.title }))] as const;
      }),
    )
      .then((entries) => {
        if (!cancelled) {
          setRelationRecords(Object.fromEntries(entries));
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [relationTargets]);

  async function saveSchema(next: { title: string; properties: PropertyDef[] }) {
    const updated = await api<Db>(`/v1/databases/${id}`, {
      method: "PATCH",
      body: JSON.stringify(next),
    });
    setDb(updated);
  }

  async function updateCell(recordId: string, propId: string, value: unknown) {
    if (!db) return;
    setCellError("");
    const previous = db;
    // Optimistically update the row so in-cell edits feel instant.
    setDb({
      ...db,
      records: (db.records ?? []).map((rec) => {
        if (rec.id !== recordId) return rec;
        const nextProps = { ...rec.properties, [propId]: value };
        return {
          ...rec,
          title: propId === "title" ? String(value || rec.title) : rec.title,
          properties: nextProps,
        };
      }),
    });
    try {
      const updated = await api<{ id: string; title: string; properties: Record<string, unknown> }>(
        `/v1/records/${recordId}`,
        {
          method: "PATCH",
          body: JSON.stringify({ properties: { [propId]: value } }),
        },
      );
      setDb((curr) =>
        curr
          ? {
              ...curr,
              records: (curr.records ?? []).map((rec) =>
                rec.id === recordId
                  ? { id: updated.id, title: updated.title, properties: updated.properties }
                  : rec,
              ),
            }
          : curr,
      );
    } catch {
      setDb(previous);
      setCellError("Could not save cell change. Reverted to previous value.");
    }
  }

  async function addRecord(event: FormEvent) {
    event.preventDefault();
    if (!newRowTitle.trim() || !db) return;
    setAdding(true);
    setAddError("");
    try {
      await api(`/v1/databases/${id}/records`, {
        method: "POST",
        body: JSON.stringify({ properties: { title: newRowTitle.trim() } }),
      });
      const next = await api<Db>(`/v1/databases/${id}?include_records=true`);
      setDb(next);
      setNewRowTitle("");
    } catch {
      setAddError("Could not create record. Try again.");
    } finally {
      setAdding(false);
    }
  }

  const allRecords = useMemo(() => db?.records ?? [], [db?.records]);
  const visibleRecords = useMemo(
    () => filterAndSortRecords(allRecords, filterQuery, sortKey, sortDir),
    [allRecords, filterQuery, sortKey, sortDir],
  );

  return (
    <Shell
      title="Table"
      action={
        db ? (
          <Button
            label="Configure columns"
            variant="secondary"
            icon={<Icon icon={CogIcon} size="sm" />}
            onClick={() => {
              setConfigKey((k) => k + 1);
              setConfigOpen(true);
            }}
          />
        ) : null
      }
    >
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

          {cellError ? (
            <Banner
              status="error"
              title={cellError}
              collapsible={false}
              isDismissable
              dismissLabel="Dismiss"
              onDismiss={() => setCellError("")}
            />
          ) : null}

          <HStack gap={3} vAlign="end" wrap="wrap" width="100%">
            <VStack style={{ flex: 1, minWidth: 200 }}>
              <TextInput
                label="Filter rows"
                type="search"
                placeholder="Filter rows…"
                value={filterQuery}
                onChange={setFilterQuery}
                isLabelHidden
                width="100%"
              />
            </VStack>
            <Selector
              label="Sort by"
              value={sortKey}
              onChange={setSortKey}
              options={db.properties.map((p) => ({ value: p.id, label: p.name }))}
            />
            <Button
              label={sortDir === "asc" ? "Ascending" : "Descending"}
              tooltip={sortDir === "asc" ? "Sort descending" : "Sort ascending"}
              variant="secondary"
              icon={<Icon icon={sortDir === "asc" ? "arrowUp" : "arrowDown"} size="sm" />}
              onClick={() => setSortDir((d) => (d === "asc" ? "desc" : "asc"))}
            />
            <Text color="secondary" type="supporting">
              {visibleRecords.length === allRecords.length
                ? `${allRecords.length} ${allRecords.length === 1 ? "row" : "rows"}`
                : `${visibleRecords.length} of ${allRecords.length} rows`}
            </Text>
          </HStack>

          {visibleRecords.length > 0 ? (
            <Table
              data={visibleRecords.map((rec) => ({
                id: rec.id,
                __record: rec,
                title: rec.title,
                ...rec.properties,
              }))}
              idKey="id"
              hasHover
              columns={db.properties.map((prop, colIndex) => ({
                key: prop.id,
                header: `${prop.name} (${propertyTypeLabel(prop.type)})`,
                width: colIndex === 0 ? proportional(2) : prop.type === "checkbox" ? pixel(110) : proportional(1),
                renderCell: (row: Record<string, unknown>) => {
                  const rec = row.__record as TableRecord;
                  return (
                    <InCellEditor
                      prop={prop}
                      isPrimary={colIndex === 0}
                      record={rec}
                      relationOptions={
                        prop.target_database_id ? relationRecords[prop.target_database_id] ?? [] : []
                      }
                      onCommit={(value) => updateCell(rec.id, prop.id, value)}
                    />
                  );
                },
              }))}
            />
          ) : (
            <EmptyState
              isCompact
              icon={<Icon icon={RecordIcon} size="md" color="secondary" />}
              title={filterQuery.trim() ? "No matching rows" : "No records yet"}
              description={
                filterQuery.trim()
                  ? "Try clearing the filter to see all rows."
                  : "Add the first record below, or configure columns first."
              }
              headingLevel={2}
            />
          )}

          <VStack as="form" gap={2} onSubmit={addRecord}>
            {addError ? <Banner status="error" title={addError} collapsible={false} /> : null}
            <HStack gap={3} vAlign="end" width="100%">
              <VStack width="100%" style={{ flex: 1, minWidth: 0 }}>
                <TextInput
                  label="New record title"
                  placeholder="Add a row…"
                  value={newRowTitle}
                  onChange={setNewRowTitle}
                  width="100%"
                />
              </VStack>
              <Button
                label="Add row"
                variant="primary"
                type="submit"
                icon={<Icon icon={PlusIcon} />}
                isLoading={adding}
                isDisabled={!newRowTitle.trim()}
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

          <TableConfiguratorDialog
            key={configKey}
            isOpen={configOpen}
            onOpenChange={setConfigOpen}
            tableTitle={db.title}
            properties={db.properties}
            spaceDatabases={spaceDatabases}
            onSave={saveSchema}
          />
        </VStack>
      ) : null}
    </Shell>
  );
}

function InCellEditor({
  prop,
  isPrimary,
  record,
  relationOptions,
  onCommit,
}: {
  prop: PropertyDef;
  isPrimary: boolean;
  record: TableRecord;
  relationOptions: RelatedRecordOption[];
  onCommit: (value: unknown) => Promise<void>;
}) {
  const raw = isPrimary ? (record.properties[prop.id] ?? record.title) : record.properties[prop.id];
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [numDraft, setNumDraft] = useState<number | null>(null);
  const cancelledRef = useRef(false);

  function startEdit() {
    cancelledRef.current = false;
    if (prop.type === "number") {
      setNumDraft(
        typeof raw === "number"
          ? raw
          : raw === null || raw === undefined || raw === ""
            ? null
            : Number(raw),
      );
    } else {
      setDraft(raw === null || raw === undefined ? "" : String(raw));
    }
    setEditing(true);
  }

  function commitText() {
    if (cancelledRef.current) {
      cancelledRef.current = false;
      return;
    }
    setEditing(false);
    const trimmed = draft.trim();
    const prev = raw === null || raw === undefined ? "" : String(raw);
    if (isPrimary && !trimmed) return;
    if (trimmed === prev) return;
    void onCommit(trimmed || null);
  }

  function commitNumber() {
    if (cancelledRef.current) {
      cancelledRef.current = false;
      return;
    }
    setEditing(false);
    const prev =
      typeof raw === "number"
        ? raw
        : raw === null || raw === undefined || raw === ""
          ? null
          : Number(raw);
    if (numDraft === prev) return;
    void onCommit(numDraft);
  }

  function onTextKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Escape") {
      event.preventDefault();
      cancelledRef.current = true;
      setEditing(false);
    } else if (event.key === "Enter") {
      event.preventDefault();
      commitText();
    }
  }

  function onNumberKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Escape") {
      event.preventDefault();
      cancelledRef.current = true;
      setEditing(false);
    } else if (event.key === "Enter") {
      event.preventDefault();
      commitNumber();
    }
  }

  // Checkbox: direct 1-click toggle right in the cell.
  if (prop.type === "checkbox") {
    return (
      <CheckboxInput
        label={prop.name}
        isLabelHidden
        value={Boolean(raw)}
        onChange={(checked) => {
          void onCommit(checked);
        }}
      />
    );
  }

  // Select: click cell directly to pick option; commits immediately on selection.
  if (prop.type === "select") {
    if (editing) {
      return (
        <Selector
          label={prop.name}
          isLabelHidden
          value={String(raw ?? "")}
          onChange={(next) => {
            setEditing(false);
            if ((next || null) !== (raw ?? null)) {
              void onCommit(next || null);
            }
          }}
          options={[
            { value: "", label: "Empty" },
            ...(prop.options ?? []).map((o) => ({ value: o, label: o })),
          ]}
        />
      );
    }
    return (
      <Button
        className="cell-trigger"
        variant="ghost"
        size="sm"
        width="100%"
        label={`Edit ${prop.name}`}
        onClick={startEdit}
      >
        {raw ? <Badge label={String(raw)} variant="neutral" /> : <Text color="secondary">—</Text>}
      </Button>
    );
  }

  // Multi-select: click cell directly to toggle options inline.
  if (prop.type === "multi_select") {
    const selected = Array.isArray(raw) ? raw.map(String) : [];
    if (editing) {
      return (
        <VStack gap={1.5}>
          {(prop.options ?? []).map((opt) => (
            <CheckboxInput
              key={opt}
              label={opt}
              value={selected.includes(opt)}
              onChange={(checked) => {
                const next = checked ? [...selected, opt] : selected.filter((v) => v !== opt);
                void onCommit(next);
              }}
            />
          ))}
          <Button label="Done" variant="secondary" size="sm" onClick={() => setEditing(false)} />
        </VStack>
      );
    }
    return (
      <Button
        className="cell-trigger"
        variant="ghost"
        size="sm"
        width="100%"
        label={`Edit ${prop.name}`}
        onClick={startEdit}
      >
        <HStack gap={1} vAlign="center" wrap="wrap">
          {selected.length > 0 ? (
            selected.map((opt) => <Badge key={opt} label={opt} variant="neutral" />)
          ) : (
            <Text color="secondary">—</Text>
          )}
        </HStack>
      </Button>
    );
  }

  // Relation: click cell directly to pick related record; open button jumps to it.
  if (prop.type === "relation") {
    const currentId = typeof raw === "string" ? raw : Array.isArray(raw) && raw[0] ? String(raw[0]) : "";
    const matched = relationOptions.find((opt) => opt.id === currentId);
    if (editing) {
      return (
        <Selector
          label={prop.name}
          isLabelHidden
          value={currentId}
          onChange={(next) => {
            setEditing(false);
            if ((next || null) !== (currentId || null)) {
              void onCommit(next || null);
            }
          }}
          options={[
            { value: "", label: "None" },
            ...relationOptions.map((o) => ({ value: o.id, label: o.title })),
          ]}
        />
      );
    }
    return (
      <HStack gap={1} vAlign="center" width="100%">
        <Button
          className="cell-trigger"
          variant="ghost"
          size="sm"
          width="100%"
          label={`Edit ${prop.name}`}
          onClick={startEdit}
        >
          {matched ? (
            <Text>{matched.title}</Text>
          ) : currentId ? (
            <Text type="code" color="secondary">{currentId.slice(0, 8)}</Text>
          ) : (
            <Text color="secondary">—</Text>
          )}
        </Button>
        {matched ? (
          <Button
            label={`Open ${matched.title}`}
            tooltip="Open record"
            variant="ghost"
            size="sm"
            isIconOnly
            href={`/records/${matched.id}`}
            icon={<Icon icon="externalLink" size="xsm" color="secondary" />}
          />
        ) : null}
      </HStack>
    );
  }

  // Date: click cell directly to pick date; commits on change.
  if (prop.type === "date" && editing) {
    return (
      <DateInput
        label={prop.name}
        isLabelHidden
        value={(draft || undefined) as `${number}${number}${number}${number}-${number}${number}-${number}${number}` | undefined}
        onChange={(next) => {
          setEditing(false);
          if ((next ?? null) !== (raw ?? null)) {
            void onCommit(next ?? null);
          }
        }}
        onBlur={() => setEditing(false)}
      />
    );
  }

  // Number: direct inline NumberInput, saves on Enter or blur.
  if (prop.type === "number" && editing) {
    return (
      <NumberInput
        label={prop.name}
        isLabelHidden
        value={numDraft}
        onChange={setNumDraft}
        onKeyDown={onNumberKeyDown}
        onBlur={commitNumber}
        hasAutoFocus
        width="100%"
      />
    );
  }

  // Text / Title / URL: direct inline TextInput, saves on Enter or blur, Escape cancels.
  if (editing) {
    return (
      <TextInput
        label={prop.name}
        type={prop.type === "url" ? "url" : "text"}
        isLabelHidden
        value={draft}
        onChange={setDraft}
        onKeyDown={onTextKeyDown}
        onBlur={commitText}
        hasAutoFocus
        width="100%"
      />
    );
  }

  // Primary Title cell: click title to edit right in cell, click Open to view record page.
  if (isPrimary) {
    return (
      <HStack gap={1} vAlign="center" width="100%">
        <Button
          className="cell-trigger"
          variant="ghost"
          size="sm"
          width="100%"
          label={`Edit ${record.title}`}
          onClick={startEdit}
        >
          <HStack gap={2} vAlign="center">
            <Icon icon={RecordIcon} size="sm" color="secondary" />
            <Text weight="medium">{String(raw ?? record.title)}</Text>
          </HStack>
        </Button>
        <Button
          label="Open"
          variant="ghost"
          size="sm"
          href={`/records/${record.id}`}
          endContent={<Icon icon="chevronRight" size="xsm" color="secondary" />}
        />
      </HStack>
    );
  }

  // URL cell: click cell to edit in place, click link icon to open URL.
  if (prop.type === "url" && raw) {
    const href = String(raw);
    return (
      <HStack gap={1} vAlign="center" width="100%">
        <Button
          className="cell-trigger"
          variant="ghost"
          size="sm"
          width="100%"
          label={`Edit ${prop.name}`}
          onClick={startEdit}
        >
          <Text>{href}</Text>
        </Button>
        <Button
          label={`Open ${href}`}
          tooltip="Open link"
          variant="ghost"
          size="sm"
          isIconOnly
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          icon={<Icon icon="externalLink" size="xsm" color="secondary" />}
        />
      </HStack>
    );
  }

  // Default cell (text, number, date, empty url): click anywhere in cell to edit in place.
  const hasValue = raw !== null && raw !== undefined && raw !== "";
  return (
    <Button
      className="cell-trigger"
      variant="ghost"
      size="sm"
      width="100%"
      label={`Edit ${prop.name}`}
      onClick={startEdit}
    >
      <Text color={hasValue ? "primary" : "secondary"}>{hasValue ? String(raw) : "—"}</Text>
    </Button>
  );
}
