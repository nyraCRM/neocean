export type PropertyKind =
  | "title"
  | "text"
  | "number"
  | "select"
  | "multi_select"
  | "date"
  | "checkbox"
  | "url"
  | "relation";

export type PropertyDef = {
  id: string;
  name: string;
  type: PropertyKind | string;
  options?: string[];
  target_database_id?: string | null;
};

export type TableRecord = {
  id: string;
  title: string;
  properties: Record<string, unknown>;
};

export const CONFIGURABLE_PROPERTY_TYPES: { value: PropertyKind; label: string }[] = [
  { value: "text", label: "Text" },
  { value: "number", label: "Number" },
  { value: "select", label: "Select" },
  { value: "multi_select", label: "Multi-select" },
  { value: "date", label: "Date" },
  { value: "checkbox", label: "Checkbox" },
  { value: "url", label: "URL" },
  { value: "relation", label: "Relation" },
];

export function propertyTypeLabel(kind: string): string {
  if (kind === "title") return "Title";
  return CONFIGURABLE_PROPERTY_TYPES.find((item) => item.value === kind)?.label ?? kind;
}

export function slugifyPropertyId(name: string, existingIds: string[]): string {
  const base =
    name
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "") || "property";
  if (!existingIds.includes(base)) return base;
  let suffix = 2;
  while (existingIds.includes(`${base}_${suffix}`)) {
    suffix += 1;
  }
  return `${base}_${suffix}`;
}

export function parseOptions(raw: string): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const part of raw.split(",")) {
    const trimmed = part.trim();
    if (!trimmed || seen.has(trimmed)) continue;
    seen.add(trimmed);
    result.push(trimmed);
  }
  return result;
}

export function formatOptions(options?: string[]): string {
  return (options ?? []).join(", ");
}

export function moveProperty(
  properties: PropertyDef[],
  index: number,
  direction: -1 | 1,
): PropertyDef[] {
  const target = index + direction;
  // Keep index 0 (primary title column) pinned at the start.
  if (index <= 0 || target <= 0 || target >= properties.length) {
    return properties;
  }
  const next = [...properties];
  const [item] = next.splice(index, 1);
  next.splice(target, 0, item);
  return next;
}

function cellText(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (Array.isArray(value)) return value.map((v) => String(v)).join(" ");
  if (typeof value === "boolean") return value ? "true" : "false";
  return String(value);
}

export function filterAndSortRecords(
  records: TableRecord[],
  query: string,
  sortKey: string,
  sortDir: "asc" | "desc",
): TableRecord[] {
  const q = query.trim().toLowerCase();
  const filtered = q
    ? records.filter((rec) => {
        if (rec.title.toLowerCase().includes(q)) return true;
        return Object.values(rec.properties).some((val) =>
          cellText(val).toLowerCase().includes(q),
        );
      })
    : [...records];

  if (!sortKey) return filtered;

  const factor = sortDir === "asc" ? 1 : -1;
  return filtered.sort((a, b) => {
    const av = sortKey === "title" ? (a.properties.title ?? a.title) : a.properties[sortKey];
    const bv = sortKey === "title" ? (b.properties.title ?? b.title) : b.properties[sortKey];
    const aEmpty = av === null || av === undefined || av === "";
    const bEmpty = bv === null || bv === undefined || bv === "";
    if (aEmpty && bEmpty) return 0;
    if (aEmpty) return 1;
    if (bEmpty) return -1;
    if (typeof av === "number" && typeof bv === "number") {
      return (av - bv) * factor;
    }
    if (typeof av === "boolean" && typeof bv === "boolean") {
      return (Number(av) - Number(bv)) * factor;
    }
    return cellText(av).localeCompare(cellText(bv), undefined, { numeric: true, sensitivity: "base" }) * factor;
  });
}
