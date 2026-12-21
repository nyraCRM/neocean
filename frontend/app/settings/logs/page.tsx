"use client";

import { Badge } from "@astryxdesign/core/Badge";
import { Banner } from "@astryxdesign/core/Banner";
import { EmptyState } from "@astryxdesign/core/EmptyState";
import { Heading } from "@astryxdesign/core/Heading";
import { HStack } from "@astryxdesign/core/HStack";
import { Icon } from "@astryxdesign/core/Icon";
import { Link } from "@astryxdesign/core/Link";
import { Selector } from "@astryxdesign/core/Selector";
import { pixel, proportional, Table } from "@astryxdesign/core/Table";
import { Text } from "@astryxdesign/core/Text";
import { VStack } from "@astryxdesign/core/VStack";
import { useEffect, useState } from "react";
import { ObjectIcon } from "@/components/Icons";
import { ContentSkeleton } from "@/components/ObjectChrome";
import { Shell } from "@/components/Shell";
import { api, objectHref, Space } from "@/lib/api";

type Event = {
  id: string;
  created_at: string;
  actor_type: string;
  actor_name: string;
  action: string;
  object_type: string;
  object_id: string;
  object_title: string;
  space_name: string;
};
type EventRow = Event & Record<string, unknown>;

export default function LogsPage() {
  const [spaces, setSpaces] = useState<Space[]>([]);
  const [spaceId, setSpaceId] = useState("all");
  const [actorType, setActorType] = useState("all");
  const [objectType, setObjectType] = useState("all");
  const [events, setEvents] = useState<Event[] | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api<{ spaces: Space[] }>("/v1/spaces").then((d) => setSpaces(d.spaces)).catch(() => undefined);
  }, []);

  useEffect(() => {
    const params = new URLSearchParams();
    if (spaceId !== "all") params.set("space_id", spaceId);
    if (actorType !== "all") params.set("actor_type", actorType);
    if (objectType !== "all") params.set("object_type", objectType);
    let cancelled = false;
    api<{ events: Event[] }>(`/v1/audit?${params}`)
      .then((d) => {
        if (cancelled) return;
        setError("");
        setEvents(d.events);
      })
      .catch(() => {
        if (!cancelled) setError("Logs could not be loaded.");
      });
    return () => {
      cancelled = true;
    };
  }, [spaceId, actorType, objectType]);

  return (
    <Shell title="Logs">
      <VStack gap={1}>
        <Heading level={1}>Logs</Heading>
        <Text color="secondary" as="p">Every write across pages, tables, records, and files, with actor and space.</Text>
      </VStack>
      <HStack gap={3} wrap="wrap">
        <Selector
          label="Space"
          value={spaceId}
          onChange={setSpaceId}
          options={[{ value: "all", label: "All spaces" }, ...spaces.map((s) => ({ value: s.id, label: s.name || "Untitled space" }))]}
        />
        <Selector
          label="Actor type"
          value={actorType}
          onChange={setActorType}
          options={[
            { value: "all", label: "All actors" },
            { value: "human", label: "Human" },
            { value: "agent", label: "Agent" },
          ]}
        />
        <Selector
          label="Object type"
          value={objectType}
          onChange={setObjectType}
          options={[
            { value: "all", label: "All types" },
            { value: "page", label: "Page" },
            { value: "database", label: "Table" },
            { value: "record", label: "Record" },
            { value: "file", label: "File" },
          ]}
        />
      </HStack>
      {error ? <Banner status="error" title={error} collapsible={false} /> : null}
      {!error && events === null ? <ContentSkeleton rows={5} /> : null}
      {!error && events && events.length === 0 ? (
        <EmptyState
          icon={<Icon icon="clock" size="lg" color="secondary" />}
          title="No log entries"
          description="Writes from humans and agents matching these filters will appear here."
          headingLevel={2}
        />
      ) : null}
      {!error && events && events.length > 0 ? (
        <Table
          data={events as EventRow[]}
          idKey="id"
          hasHover
          columns={[
            {
              key: "created_at",
              header: "Time",
              width: pixel(175),
              renderCell: (event) => <Text type="supporting" color="secondary">{new Date(event.created_at).toLocaleString()}</Text>,
            },
            {
              key: "actor_name",
              header: "Actor",
              width: proportional(1),
              renderCell: (event) => (
                <HStack gap={2} vAlign="center">
                  <Badge variant={event.actor_type === "agent" ? "info" : "neutral"} label={event.actor_type === "agent" ? "Agent" : "Human"} />
                  <Text>{event.actor_name}</Text>
                </HStack>
              ),
            },
            { key: "action", header: "Action", width: pixel(110) },
            {
              key: "object_title",
              header: "Object",
              width: proportional(2),
              renderCell: (event) => (
                <HStack gap={2} vAlign="center">
                  <ObjectIcon type={event.object_type} size="sm" color="secondary" />
                  <Link href={objectHref(event.object_type, event.object_id)}>{event.object_title}</Link>
                </HStack>
              ),
            },
            { key: "space_name", header: "Space", width: pixel(140) },
          ]}
        />
      ) : null}
    </Shell>
  );
}
