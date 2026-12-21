"use client";

import Link from "next/link";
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

export default function AuditPage() {
  const [spaces, setSpaces] = useState<Space[]>([]);
  const [spaceId, setSpaceId] = useState("");
  const [actorType, setActorType] = useState("");
  const [objectType, setObjectType] = useState("");
  const [events, setEvents] = useState<Event[]>([]);

  useEffect(() => {
    api<{ spaces: Space[] }>("/v1/spaces").then((d) => setSpaces(d.spaces)).catch(() => undefined);
  }, []);

  useEffect(() => {
    const params = new URLSearchParams();
    if (spaceId) params.set("space_id", spaceId);
    if (actorType) params.set("actor_type", actorType);
    if (objectType) params.set("object_type", objectType);
    api<{ events: Event[] }>(`/v1/audit?${params}`).then((d) => setEvents(d.events)).catch(() => undefined);
  }, [spaceId, actorType, objectType]);

  return (
    <Shell title="Audit">
      <h1 className="view-title">Audit writes</h1>
      <div className="filters">
        <label className="field-label" htmlFor="space">Space</label>
        <select id="space" value={spaceId} onChange={(e) => setSpaceId(e.target.value)}>
          <option value="">All spaces</option>
          {spaces.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
        <label className="field-label" htmlFor="actor">Actor type</label>
        <select id="actor" value={actorType} onChange={(e) => setActorType(e.target.value)}>
          <option value="">All</option>
          <option value="human">Human</option>
          <option value="agent">Agent</option>
        </select>
        <label className="field-label" htmlFor="otype">Object type</label>
        <select id="otype" value={objectType} onChange={(e) => setObjectType(e.target.value)}>
          <option value="">All</option>
          <option value="page">Page</option>
          <option value="database">Table</option>
          <option value="record">Record</option>
          <option value="file">File</option>
        </select>
      </div>
      <ul className="tree">
        {events.map((event) => (
          <li key={event.id}>
            <span className="muted">{new Date(event.created_at).toLocaleString()} · {event.actor_type} {event.actor_name} · {event.action} · {event.object_type} · {event.space_name} · </span>
            <Link href={objectHref(event.object_type, event.object_id)}>{event.object_title}</Link>
          </li>
        ))}
      </ul>
    </Shell>
  );
}
