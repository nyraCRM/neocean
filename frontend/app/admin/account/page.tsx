"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Shell } from "@/components/Shell";
import { api, Me } from "@/lib/api";

export default function AccountPage() {
  const router = useRouter();
  const [me, setMe] = useState<Me | null>(null);

  useEffect(() => {
    api<Me>("/v1/auth/me").then(setMe).catch(() => undefined);
  }, []);

  return (
    <Shell title="Account">
      <div className="page-head">
        <h1 className="view-title">Account</h1>
        <p className="page-lead">The signed-in human for this workspace.</p>
      </div>
      <div className="panel stack">
        <p><span className="muted">User id</span><br />{me?.userid || "—"}</p>
        <p><span className="muted">Role</span><br />{me?.is_admin ? "Admin" : "Member"}</p>
        <button
          className="btn-secondary"
          type="button"
          onClick={async () => {
            await api("/v1/auth/logout", { method: "POST" }).catch(() => undefined);
            router.replace("/signin");
          }}
        >
          Sign out
        </button>
      </div>
    </Shell>
  );
}
