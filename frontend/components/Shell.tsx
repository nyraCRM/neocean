"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api, Me } from "@/lib/api";

const NAV = [
  { href: "/", label: "Search" },
  { href: "/browse", label: "Browse" },
  { href: "/audit", label: "Audit" },
  { href: "/admin", label: "Admin" },
];

export function Shell({
  title,
  action,
  children,
}: {
  title: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [me, setMe] = useState<Me | null>(null);
  const [menu, setMenu] = useState(false);

  useEffect(() => {
    api<Me>("/v1/auth/me")
      .then(setMe)
      .catch(() => router.replace("/signin"));
  }, [router]);

  async function signOut() {
    await api("/v1/auth/logout", { method: "POST" }).catch(() => undefined);
    router.replace("/signin");
  }

  if (!me) return <p className="muted" style={{ padding: 24 }}>Loading</p>;

  const nav = (
    <nav className="nav" aria-label="Workspace">
      {NAV.filter((item) => item.href !== "/admin" || me.is_admin).map((item) => (
        <Link
          key={item.href}
          href={item.href}
          aria-current={pathname === item.href ? "page" : undefined}
          onClick={() => setMenu(false)}
        >
          {item.label}
        </Link>
      ))}
    </nav>
  );

  return (
    <>
      <a className="skip" href="#content">Skip to content</a>
      <div className="app">
        <aside className="rail">
          <Link className="brand" href="/">
            <Image src="/logo.png" alt="" width={40} height={40} />
            Neocean
          </Link>
          {nav}
          <p className="rail-foot">
            {me.userid}
            <br />
            <button type="button" onClick={signOut}>Sign out</button>
          </p>
        </aside>
        <div className="main-col">
          <header className="top">
            <div className="row">
              <button className="btn-secondary menu-btn" type="button" onClick={() => setMenu(true)}>
                Menu
              </button>
              <p className="top-label">{title}</p>
            </div>
            {action}
          </header>
          <main className="work" id="content">{children}</main>
        </div>
      </div>
      <div className={`sheet${menu ? " open" : ""}`}>
        <div className="row" style={{ justifyContent: "space-between" }}>
          <span className="brand"><Image src="/logo.png" alt="" width={40} height={40} /> Neocean</span>
          <button className="btn-secondary" type="button" onClick={() => setMenu(false)}>Close</button>
        </div>
        {nav}
        <p className="rail-foot">
          {me.userid}
          <br />
          <button type="button" onClick={signOut}>Sign out</button>
        </p>
      </div>
    </>
  );
}
