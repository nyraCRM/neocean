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
      <div className="page-head">
        <h1 className="view-title">Browse</h1>
        <p className="page-lead">Open a space to walk its pages, tables, and files.</p>
      </div>
      <div className="table-card">
        <table className="data">
          <thead>
            <tr>
              <th>Space</th>
              <th>Pages</th>
              <th>Tables</th>
              <th>Files</th>
            </tr>
          </thead>
          <tbody>
            {spaces.map((space) => (
              <tr key={space.id}>
                <td><Link href={`/browse/${space.id}`}>{space.name}</Link></td>
                <td>{space.page_count}</td>
                <td>{space.database_count}</td>
                <td>{space.file_count}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Shell>
  );
}
