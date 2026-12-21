"use client";

import { Badge } from "@astryxdesign/core/Badge";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { Dialog, DialogHeader } from "@astryxdesign/core/Dialog";
import { Divider } from "@astryxdesign/core/Divider";
import { Heading } from "@astryxdesign/core/Heading";
import { HStack } from "@astryxdesign/core/HStack";
import { Icon } from "@astryxdesign/core/Icon";
import { Section } from "@astryxdesign/core/Section";
import { Selector } from "@astryxdesign/core/Selector";
import { Text } from "@astryxdesign/core/Text";
import { TextInput } from "@astryxdesign/core/TextInput";
import { VStack } from "@astryxdesign/core/VStack";
import { FormEvent, useState } from "react";
import { PlusIcon } from "@/components/Icons";
import {
  CONFIGURABLE_PROPERTY_TYPES,
  formatOptions,
  moveProperty,
  parseOptions,
  PropertyDef,
  PropertyKind,
  slugifyPropertyId,
} from "@/lib/table-schema";

export type SpaceDatabaseOption = {
  id: string;
  title: string;
};

export function TableConfiguratorDialog({
  isOpen,
  onOpenChange,
  tableTitle,
  properties,
  spaceDatabases,
  onSave,
}: {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  tableTitle: string;
  properties: PropertyDef[];
  spaceDatabases: SpaceDatabaseOption[];
  onSave: (next: { title: string; properties: PropertyDef[] }) => Promise<void>;
}) {
  const [title, setTitle] = useState(tableTitle);
  const [cols, setCols] = useState<PropertyDef[]>(properties);
  const [optionDrafts, setOptionDrafts] = useState<Record<string, string>>(() =>
    Object.fromEntries(properties.map((p) => [p.id, formatOptions(p.options)])),
  );
  const [newName, setNewName] = useState("");
  const [newType, setNewType] = useState<PropertyKind>("text");
  const [newOptions, setNewOptions] = useState("");
  const [newTarget, setNewTarget] = useState(spaceDatabases[0]?.id ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  function updateCol(index: number, patch: Partial<PropertyDef>) {
    setCols((prev) => prev.map((col, i) => (i === index ? { ...col, ...patch } : col)));
  }

  function removeCol(index: number) {
    if (index === 0) return;
    setCols((prev) => prev.filter((_, i) => i !== index));
  }

  function addColumn() {
    const trimmed = newName.trim();
    if (!trimmed) {
      setError("Enter a column name before adding.");
      return;
    }
    if (newType === "relation" && !newTarget) {
      setError("Select a target table in this space for a relation column.");
      return;
    }
    setError("");
    const id = slugifyPropertyId(
      trimmed,
      cols.map((c) => c.id),
    );
    const parsedOptions = newType === "select" || newType === "multi_select" ? parseOptions(newOptions) : [];
    const added: PropertyDef = {
      id,
      name: trimmed,
      type: newType,
      options: parsedOptions,
      target_database_id: newType === "relation" ? newTarget : null,
    };
    setCols((prev) => [...prev, added]);
    setOptionDrafts((prev) => ({ ...prev, [id]: formatOptions(parsedOptions) }));
    setNewName("");
    setNewType("text");
    setNewOptions("");
  }

  async function handleSave(event: FormEvent) {
    event.preventDefault();
    if (!title.trim()) {
      setError("Table title cannot be empty.");
      return;
    }
    for (const col of cols) {
      if (!col.name.trim()) {
        setError("Every column must have a name.");
        return;
      }
      if (col.type === "relation" && !col.target_database_id) {
        setError(`Relation column "${col.name}" needs a target table.`);
        return;
      }
    }
    setSaving(true);
    setError("");
    try {
      const normalized: PropertyDef[] = cols.map((col) => {
        const isSelect = col.type === "select" || col.type === "multi_select";
        return {
          id: col.id,
          name: col.name.trim(),
          type: col.type,
          options: isSelect ? parseOptions(optionDrafts[col.id] ?? formatOptions(col.options)) : [],
          target_database_id: col.type === "relation" ? col.target_database_id ?? null : null,
        };
      });
      await onSave({ title: title.trim(), properties: normalized });
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save table schema.");
    } finally {
      setSaving(false);
    }
  }

  const relationOptions = spaceDatabases.map((d) => ({ value: d.id, label: d.title }));

  return (
    <Dialog isOpen={isOpen} onOpenChange={onOpenChange} purpose="form">
      <DialogHeader
        title="Configure table"
        subtitle="Add, rename, reorder, or change column types. Changes apply immediately to every row."
        onOpenChange={onOpenChange}
      />
      <VStack as="form" gap={4} padding={4} onSubmit={handleSave}>
        {error ? <Banner status="error" title={error} collapsible={false} /> : null}

        <TextInput label="Table title" value={title} onChange={setTitle} isRequired />

        <Divider />

        <VStack gap={3}>
          <Heading level={3}>Columns</Heading>
          {cols.map((col, index) => {
            const isTitle = index === 0 || col.type === "title";
            const isSelect = col.type === "select" || col.type === "multi_select";
            const previewOptions = isSelect
              ? parseOptions(optionDrafts[col.id] ?? formatOptions(col.options))
              : [];

            return (
              <Section key={col.id} variant="muted" padding={3}>
                <VStack gap={3}>
                  <HStack gap={2} vAlign="end" wrap="wrap">
                    <VStack style={{ flex: 2, minWidth: 160 }}>
                      <TextInput
                        label="Column name"
                        value={col.name}
                        onChange={(v) => updateCol(index, { name: v })}
                        width="100%"
                      />
                    </VStack>
                    <VStack style={{ flex: 1, minWidth: 140 }}>
                      {isTitle ? (
                        <TextInput label="Type" value="Title" onChange={() => undefined} isDisabled width="100%" />
                      ) : (
                        <Selector
                          label="Type"
                          value={col.type}
                          onChange={(nextType) =>
                            updateCol(index, {
                              type: nextType,
                              target_database_id:
                                nextType === "relation"
                                  ? col.target_database_id || spaceDatabases[0]?.id || null
                                  : null,
                            })
                          }
                          options={CONFIGURABLE_PROPERTY_TYPES}
                        />
                      )}
                    </VStack>
                    {!isTitle ? (
                      <HStack gap={1} vAlign="center">
                        <Button
                          label={`Move ${col.name} up`}
                          tooltip="Move left"
                          variant="ghost"
                          size="sm"
                          isIconOnly
                          isDisabled={index <= 1}
                          icon={<Icon icon="arrowUp" size="sm" />}
                          onClick={() => setCols((prev) => moveProperty(prev, index, -1))}
                        />
                        <Button
                          label={`Move ${col.name} down`}
                          tooltip="Move right"
                          variant="ghost"
                          size="sm"
                          isIconOnly
                          isDisabled={index >= cols.length - 1}
                          icon={<Icon icon="arrowDown" size="sm" />}
                          onClick={() => setCols((prev) => moveProperty(prev, index, 1))}
                        />
                        <Button
                          label={`Remove ${col.name}`}
                          tooltip="Remove column"
                          variant="ghost"
                          size="sm"
                          isIconOnly
                          icon={<Icon icon="close" size="sm" />}
                          onClick={() => removeCol(index)}
                        />
                      </HStack>
                    ) : null}
                  </HStack>

                  {isSelect ? (
                    <VStack gap={2}>
                      <TextInput
                        label="Options (comma-separated)"
                        value={optionDrafts[col.id] ?? ""}
                        onChange={(v) => setOptionDrafts((prev) => ({ ...prev, [col.id]: v }))}
                        placeholder="Todo, In Progress, Done"
                        width="100%"
                      />
                      {previewOptions.length > 0 ? (
                        <HStack gap={1.5} wrap="wrap">
                          {previewOptions.map((opt) => (
                            <Badge key={opt} label={opt} variant="neutral" />
                          ))}
                        </HStack>
                      ) : null}
                    </VStack>
                  ) : null}

                  {col.type === "relation" ? (
                    relationOptions.length > 0 ? (
                      <Selector
                        label="Target table (same space)"
                        value={col.target_database_id ?? ""}
                        onChange={(nextTarget) => updateCol(index, { target_database_id: nextTarget })}
                        options={relationOptions}
                      />
                    ) : (
                      <Text color="secondary" type="supporting">
                        Create another table in this space to link records via relation.
                      </Text>
                    )
                  ) : null}
                </VStack>
              </Section>
            );
          })}
        </VStack>

        <Divider />

        <VStack gap={3}>
          <Heading level={3}>Add column</Heading>
          <HStack gap={2} vAlign="end" wrap="wrap">
            <VStack style={{ flex: 2, minWidth: 160 }}>
              <TextInput
                label="New column name"
                value={newName}
                onChange={setNewName}
                placeholder="e.g. Status, Priority, Owner"
                width="100%"
              />
            </VStack>
            <VStack style={{ flex: 1, minWidth: 140 }}>
              <Selector
                label="Type"
                value={newType}
                onChange={(v) => setNewType(v as PropertyKind)}
                options={CONFIGURABLE_PROPERTY_TYPES}
              />
            </VStack>
            <Button
              label="Add column"
              variant="secondary"
              icon={<Icon icon={PlusIcon} />}
              onClick={addColumn}
            />
          </HStack>
          {newType === "select" || newType === "multi_select" ? (
            <TextInput
              label="Options (comma-separated)"
              value={newOptions}
              onChange={setNewOptions}
              placeholder="High, Medium, Low"
              width="100%"
            />
          ) : null}
          {newType === "relation" ? (
            relationOptions.length > 0 ? (
              <Selector
                label="Target table (same space)"
                value={newTarget}
                onChange={setNewTarget}
                options={relationOptions}
              />
            ) : (
              <Text color="secondary" type="supporting">
                No other tables in this space yet.
              </Text>
            )
          ) : null}
        </VStack>

        <Divider />

        <HStack gap={2} hAlign="end">
          <Button label="Cancel" variant="secondary" isDisabled={saving} onClick={() => onOpenChange(false)} />
          <Button label="Save table schema" variant="primary" type="submit" isLoading={saving} />
        </HStack>
      </VStack>
    </Dialog>
  );
}
