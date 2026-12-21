"use client";

import { Heading } from "@astryxdesign/core/Heading";
import { HStack } from "@astryxdesign/core/HStack";
import { Link } from "@astryxdesign/core/Link";
import { Selector } from "@astryxdesign/core/Selector";
import { Table } from "@astryxdesign/core/Table";
import { Text } from "@astryxdesign/core/Text";
import { VStack } from "@astryxdesign/core/VStack";
import { useEffect, useState } from "react";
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

export default function AuditPage() {
  const [spaces, setSpaces] = useState<Space[]>([]);
  const [spaceId, setSpaceId] = useState("all");
  const [actorType, setActorType] = useState("all");
  const [objectType, setObjectType] = useState("all");
  const [events, setEvents] = useState<Event[]>([]);

  useEffect(() => {
    api<{ spaces: Space[] }>("/v1/spaces").then((d) => setSpaces(d.spaces)).catch(() => undefined);
  }, []);

  useEffect(() => {
    const params = new URLSearchParams();
    if (spaceId !== "all") params.set("space_id", spaceId);
    if (actorType !== "all") params.set("actor_type", actorType);
    if (objectType !== "all") params.set("object_type", objectType);
    api<{ events: Event[] }>(`/v1/audit?${params}`).then((d) => setEvents(d.events)).catch(() => undefined);
  }, [spaceId, actorType, objectType]);

  return (
    <Shell title="Audit">
      <VStack gap={2}>
        <Heading level={1}>Audit</Heading>
        <Text color="secondary" as="p">Every write, with actor, object, and space.</Text>
      </VStack>
      <HStack gap={3} wrap="wrap">
        <Selector
          label="Space"
          value={spaceId}
          onChange={setSpaceId}
          options={[{ value: "all", label: "All spaces" }, ...spaces.map((s) => ({ value: s.id, label: s.name }))]}
        />
        <Selector
          label="Actor type"
          value={actorType}
          onChange={setActorType}
          options={[
            { value: "all", label: "All" },
            { value: "human", label: "Human" },
            { value: "agent", label: "Agent" },
          ]}
        />
        <Selector
          label="Object type"
          value={objectType}
          onChange={setObjectType}
          options={[
            { value: "all", label: "All" },
            { value: "page", label: "Page" },
            { value: "database", label: "Table" },
            { value: "record", label: "Record" },
            { value: "file", label: "File" },
          ]}
        />
      </HStack>
      <Table
        data={events as EventRow[]}
        idKey="id"
        hasHover
        columns={[
          { key: "created_at", header: "Time", renderCell: (event) => new Date(event.created_at).toLocaleString() },
          { key: "actor_name", header: "Actor", renderCell: (event) => `${event.actor_type} ${event.actor_name}` },
          { key: "action", header: "Action" },
          { key: "object_title", header: "Object", renderCell: (event) => <Link href={objectHref(event.object_type, event.object_id)}>{event.object_title}</Link> },
          { key: "space_name", header: "Space" },
        ]}
      />
    </Shell>
  );
}
