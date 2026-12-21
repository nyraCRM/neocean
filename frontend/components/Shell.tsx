"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { api, Me } from "@/lib/api";

const NAV = [
  { href: "/", label: "Search" },
  { href: "/browse", label: "Browse" },
  { href: "/audit", label: "Audit" },
  { href: "/admin", label: "Admin" },
];

function navCurrent(href: string, pathname: string) {
  if (href === "/") return pathname === "/";
  if (href === "/browse") {
    return ["/browse", "/pages", "/records", "/databases", "/files"].some(
      (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
    );
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}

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
  const dialogRef = useRef<HTMLDialogElement>(null);
  const menuBtnRef = useRef<HTMLButtonElement>(null);
  const [me, setMe] = useState<Me | null>(null);
  const [menu, setMenu] = useState(false);

  useEffect(() => {
    api<Me>("/v1/auth/me")
      .then(setMe)
      .catch(() => router.replace("/signin"));
  }, [router]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (menu) {
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
      menuBtnRef.current?.focus();
    }
  }, [menu]);

  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)");
    const onChange = () => {
      if (mq.matches) setMenu(false);
    };
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  async function signOut() {
    await api("/v1/auth/logout", { method: "POST" }).catch(() => undefined);
    router.replace("/signin");
  }

  function skipToContent(event: React.MouseEvent<HTMLAnchorElement>) {
    const main = document.getElementById("content");
    if (!main) return;
    event.preventDefault();
    main.focus();
  }

  if (!me) {
    return (
      <>
        <a className="skip" href="#content" onClick={skipToContent}>Skip to content</a>
        <main className="work" id="content" tabIndex={-1}>
          <p className="muted" role="status">Loading</p>
        </main>
      </>
    );
  }

  const nav = (
    <nav className="nav" aria-label="Workspace">
      {NAV.filter((item) => item.href !== "/admin" || me.is_admin).map((item) => (
        <Link
          key={item.href}
          href={item.href}
          aria-current={navCurrent(item.href, pathname) ? "page" : undefined}
          onClick={() => setMenu(false)}
        >
          {item.label}
        </Link>
      ))}
    </nav>
  );

  return (
    <>
      <a className="skip" href="#content" onClick={skipToContent}>Skip to content</a>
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
              <button
                ref={menuBtnRef}
                className="btn-secondary menu-btn"
                type="button"
                aria-expanded={menu}
                aria-controls="workspace-menu"
                onClick={() => setMenu(true)}
              >
                Menu
              </button>
              <p className="top-label">{title}</p>
            </div>
            {action}
          </header>
          <main className="work" id="content" tabIndex={-1}>{children}</main>
        </div>
      </div>
      <dialog
        ref={dialogRef}
        className="sheet"
        id="workspace-menu"
        aria-label="Workspace menu"
        onClose={() => setMenu(false)}
      >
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
      </dialog>
    </>
  );
}
