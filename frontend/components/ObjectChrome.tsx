"use client";

import { Banner } from "@astryxdesign/core/Banner";
import { BreadcrumbItem, Breadcrumbs } from "@astryxdesign/core/Breadcrumbs";
import { Button } from "@astryxdesign/core/Button";
import { Divider } from "@astryxdesign/core/Divider";
import { HStack } from "@astryxdesign/core/HStack";
import { Icon } from "@astryxdesign/core/Icon";
import { Skeleton } from "@astryxdesign/core/Skeleton";
import { Text } from "@astryxdesign/core/Text";
import { VStack } from "@astryxdesign/core/VStack";
import { useState } from "react";
import { FolderIcon } from "@/components/Icons";

export function ObjectBreadcrumbs({
  spaceName,
  spaceId,
  parentPath = [],
  current,
}: {
  spaceName?: string;
  spaceId?: string;
  parentPath?: string[];
  current?: string;
}) {
  const pathSegments = parentPath.filter((seg) => seg && seg !== spaceName);
  return (
    <Breadcrumbs variant="supporting">
      <BreadcrumbItem href="/browse">Browse</BreadcrumbItem>
      {spaceName ? (
        <BreadcrumbItem
          href={spaceId ? `/browse/${spaceId}` : undefined}
          startIcon={<Icon icon={FolderIcon} size="xsm" />}
          isCurrent={!pathSegments.length && !current}
        >
          {spaceName}
        </BreadcrumbItem>
      ) : null}
      {pathSegments.map((segment, index) => (
        <BreadcrumbItem key={`${segment}-${index}`}>{segment}</BreadcrumbItem>
      ))}
      {current ? <BreadcrumbItem isCurrent>{current}</BreadcrumbItem> : null}
    </Breadcrumbs>
  );
}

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
    <HStack gap={2} vAlign="center" wrap="wrap">
      <Icon icon="clock" size="sm" color="secondary" />
      <Text color="secondary" type="supporting">
        {space_name} · {actor_type} {actor_name} · {new Date(updated_at).toLocaleString()}
      </Text>
    </HStack>
  );
}

export function DeleteControl({
  label = "Delete this object",
  onDelete,
}: {
  label?: string;
  onDelete: () => Promise<void>;
}) {
  const [confirm, setConfirm] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  return (
    <VStack gap={3}>
      <Divider />
      <HStack gap={2} vAlign="center" wrap="wrap">
        <Button
          label={confirm ? "Confirm delete" : label}
          variant={confirm ? "destructive" : "secondary"}
          isLoading={pending}
          onClick={async () => {
            if (!confirm) {
              setConfirm(true);
              return;
            }
            setPending(true);
            setError("");
            try {
              await onDelete();
            } catch {
              setError("Delete failed. Try again.");
              setPending(false);
            }
          }}
        />
        {confirm ? (
          <Button
            label="Cancel"
            variant="ghost"
            isDisabled={pending}
            onClick={() => {
              setConfirm(false);
              setError("");
            }}
          />
        ) : null}
      </HStack>
      {error ? <Banner status="error" title={error} collapsible={false} /> : null}
    </VStack>
  );
}

export function ContentSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <VStack gap={3}>
      <Skeleton width="35%" height={28} />
      <Skeleton width="60%" height={16} />
      {Array.from({ length: rows }).map((_, index) => (
        <Skeleton key={index} width="100%" height={40} index={index} />
      ))}
    </VStack>
  );
}

export function formatBytes(bytes: number) {
  if (!Number.isFinite(bytes) || bytes < 1024) return `${bytes} B`;
  const units = ["KB", "MB", "GB", "TB"];
  let value = bytes / 1024;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${value.toFixed(value >= 10 ? 0 : 1)} ${units[unit]}`;
}
