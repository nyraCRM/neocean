"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Shell } from "@/components/Shell";
import { api, Space } from "@/lib/api";

export default function BrowsePage() {
  const [spaces, setSpaces] = useState<Space[]>([]);
  useEffect(() => {
    api<{ spaces: Space[] }>("/v1/spaces").then((d) => setSpaces(d.spaces)).catch(() => undefined);
  }, []);
  return (
    <Shell title="Browse">
      <h1 className="view-title">Browse spaces</h1>
      <ul className="tree">
        {spaces.map((space) => (
          <li key={space.id}>
            <Link href={`/browse/${space.id}`}>{space.name}</Link>
            <span className="muted"> · {space.page_count} pages · {space.database_count} tables · {space.file_count} files</span>
          </li>
        ))}
      </ul>
    </Shell>
  );
}
