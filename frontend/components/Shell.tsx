"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { api, Me, objectHref, Space } from "@/lib/api";

type TreeNode = { object_type: string; id: string; title: string; children: TreeNode[] };
type SpaceTree = { space: Space; tree: TreeNode[] };

const NAV = [
  { href: "/", label: "Search", group: "Workspace", icon: "search" },
  { href: "/browse", label: "Browse", group: "Workspace", icon: "browse" },
  { href: "/audit", label: "Audit", group: "Workspace", icon: "audit" },
  { href: "/keys", label: "API Keys", group: "Developer", icon: "keys", admin: true },
  { href: "/admin", label: "Settings", group: "Developer", icon: "admin", admin: true },
] as const;

const SETTINGS_NAV = [
  { href: "/admin", label: "Spaces", group: "Organization", icon: "browse" },
  { href: "/admin/members", label: "Team", group: "Organization", icon: "team" },
  { href: "/admin/rewrite", label: "Rewrite", group: "Organization", icon: "rewrite" },
  { href: "/admin/account", label: "Account", group: "Personal", icon: "account" },
] as const;

function navCurrent(href: string, pathname: string) {
  if (href === "/") return pathname === "/";
  if (href === "/browse") {
    return ["/browse", "/pages", "/records", "/databases", "/files"].some(
      (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
    );
  }
  if (href === "/admin") return pathname === "/admin";
  return pathname === href || pathname.startsWith(`${href}/`);
}

function railCollapsed() {
  return localStorage.getItem("neocean.rail") === "1";
}

function setRailCollapsed(next: boolean) {
  localStorage.setItem("neocean.rail", next ? "1" : "0");
  window.dispatchEvent(new Event("neocean-rail"));
}

function subscribeRail(onStoreChange: () => void) {
  window.addEventListener("neocean-rail", onStoreChange);
  window.addEventListener("storage", onStoreChange);
  return () => {
    window.removeEventListener("neocean-rail", onStoreChange);
    window.removeEventListener("storage", onStoreChange);
  };
}

function Icon({ name }: { name: string }) {
  const common = { viewBox: "0 0 16 16", fill: "none", stroke: "currentColor", strokeWidth: 1.4, "aria-hidden": true as const };
  if (name === "search") return <svg {...common}><circle cx="7" cy="7" r="4.2" /><path d="M10.2 10.2 13.5 13.5" /></svg>;
  if (name === "browse") return <svg {...common}><path d="M2.5 4.5h11M2.5 8h11M2.5 11.5h7" /></svg>;
  if (name === "audit") return <svg {...common}><path d="M3 12.5 6.2 8l2.3 2.4L13 4.5" /></svg>;
  if (name === "admin") return <svg {...common}><circle cx="8" cy="8" r="2.2" /><path d="M8 2.4v1.4M8 12.2v1.4M2.4 8h1.4M12.2 8h1.4M4 4l1 1M11 11l1 1M12 4l-1 1M5 11l-1 1" /></svg>;
  if (name === "keys") return <svg {...common}><circle cx="5.5" cy="8" r="2.2" /><path d="M7.6 8H13.5M11.2 8v2.2" /></svg>;
  if (name === "team") return <svg {...common}><circle cx="6" cy="6" r="2" /><path d="M2.8 12.2c.4-2 1.7-3 3.2-3s2.8 1 3.2 3" /><circle cx="11" cy="6.4" r="1.6" /><path d="M10.2 12.2c.3-1.4 1.2-2.2 2.4-2.2" /></svg>;
  if (name === "rewrite") return <svg {...common}><path d="M3 4.5h10M3 8h7M3 11.5h5" /></svg>;
  if (name === "account") return <svg {...common}><circle cx="8" cy="6" r="2.2" /><path d="M3.5 13c.6-2.4 2.3-3.6 4.5-3.6s3.9 1.2 4.5 3.6" /></svg>;
  if (name === "collapse") return <svg {...common}><rect x="2.5" y="3" width="11" height="10" rx="1.5" /><path d="M6.5 3v10" /></svg>;
  return null;
}

function RailTree({ nodes, depth }: { nodes: TreeNode[]; depth: number }) {
  return (
    <ul className="rail-tree" style={{ paddingLeft: depth ? 16 : 0 }}>
      {nodes.map((node) => (
        <li key={node.id}>
          <Link href={objectHref(node.object_type, node.id)}>
            <span>{node.object_type === "database" ? `Table · ${node.title}` : node.title}</span>
          </Link>
          {node.children.length ? <RailTree nodes={node.children} depth={depth + 1} /> : null}
        </li>
      ))}
    </ul>
  );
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
  const paletteRef = useRef<HTMLDialogElement>(null);
  const menuBtnRef = useRef<HTMLButtonElement>(null);
  const [me, setMe] = useState<Me | null>(null);
  const [menu, setMenu] = useState(false);
  const collapsed = useSyncExternalStore(subscribeRail, railCollapsed, () => false);
  const [palette, setPalette] = useState(false);
  const [query, setQuery] = useState("");
  const [trees, setTrees] = useState<SpaceTree[]>([]);
  const settings = pathname.startsWith("/admin");

  useEffect(() => {
    api<Me>("/v1/auth/me")
      .then(setMe)
      .catch(() => router.replace("/signin"));
  }, [router]);

  useEffect(() => {
    if (!me || settings) return;
    let cancelled = false;
    api<{ spaces: Space[] }>("/v1/spaces")
      .then(async (d) => {
        const next = await Promise.all(
          d.spaces.map(async (space) => {
            const data = await api<{ tree: TreeNode[] }>(`/v1/spaces/${space.id}/tree`);
            return { space, tree: data.tree };
          }),
        );
        if (!cancelled) setTrees(next);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [me, settings, pathname]);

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
    const dialog = paletteRef.current;
    if (!dialog) return;
    if (palette) {
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [palette]);

  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)");
    const onChange = () => {
      if (mq.matches) setMenu(false);
    };
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setPalette(true);
      }
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "b") {
        event.preventDefault();
        setRailCollapsed(!railCollapsed());
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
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

  function goSearch(event: React.FormEvent) {
    event.preventDefault();
    const q = query.trim();
    setPalette(false);
    router.push(q ? `/?q=${encodeURIComponent(q)}` : "/");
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

  const items = NAV.filter((item) => !("admin" in item && item.admin) || me.is_admin);
  const groups = ["Workspace", "Developer"] as const;
  const settingGroups = ["Organization", "Personal"] as const;

  const nav = (
    <nav className="nav" aria-label="Workspace">
      {settings ? (
        <>
          <Link href="/" aria-label="Settings, back to the app" onClick={() => setMenu(false)}>← <span>Settings</span></Link>
          {settingGroups.map((group) => (
            <div key={group}>
              <p className="nav-label">{group}</p>
              {SETTINGS_NAV.filter((item) => item.group === group).map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={navCurrent(item.href, pathname) ? "page" : undefined}
                  onClick={() => setMenu(false)}
                >
                  <Icon name={item.icon} />
                  <span>{item.label}</span>
                </Link>
              ))}
            </div>
          ))}
        </>
      ) : (
        <>
          {groups.map((group) => {
            const groupItems = items.filter((item) => item.group === group);
            if (!groupItems.length) return null;
            return (
              <div key={group}>
                <p className="nav-label">{group}</p>
                {groupItems.map((item) => (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={navCurrent(item.href, pathname) ? "page" : undefined}
                    onClick={() => setMenu(false)}
                  >
                    <Icon name={item.icon} />
                    <span>{item.label}</span>
                  </Link>
                ))}
              </div>
            );
          })}
          <div className="rail-spaces">
            <p className="nav-label">Neocean</p>
            {trees.map(({ space, tree }) => (
              <div key={space.id} className="rail-space">
                <Link href={`/browse/${space.id}`} onClick={() => setMenu(false)}>
                  <span>{space.name || "Untitled space"}</span>
                </Link>
                {tree.length ? <RailTree nodes={tree} depth={0} /> : <p className="muted rail-empty">No pages in this space.</p>}
              </div>
            ))}
          </div>
        </>
      )}
    </nav>
  );

  const rail = (
    <>
      <div className="rail-top">
        <Link className="brand" href="/">
          <Image src="/logo.png" alt="" width={28} height={28} />
          <span>Neocean</span>
        </Link>
        <button className="icon-btn" type="button" aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"} onClick={() => setRailCollapsed(!railCollapsed())}>
          <Icon name="collapse" />
        </button>
      </div>
      <button className="search-launch" type="button" onClick={() => setPalette(true)}>
        <Icon name="search" />
        <span>Search…</span>
        <kbd>⌘K</kbd>
      </button>
      {nav}
      <div className="rail-foot">
        <span className="avatar" aria-hidden="true">{me.userid.slice(0, 1).toUpperCase()}</span>
        <div className="who"><strong>{me.userid}</strong></div>
        <button type="button" onClick={signOut}>Sign out</button>
      </div>
    </>
  );

  return (
    <>
      <a className="skip" href="#content" onClick={skipToContent}>Skip to content</a>
      <div className={`app${collapsed ? " collapsed" : ""}`}>
        <aside className="rail">{rail}</aside>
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
              <p className="muted">{title}</p>
            </div>
          </header>
          <main className="work" id="content" tabIndex={-1}>
            {action ? <div className="object-actions">{action}</div> : null}
            {children}
          </main>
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
          <span className="brand"><Image src="/logo.png" alt="" width={28} height={28} /> Neocean</span>
          <button className="btn-secondary" type="button" onClick={() => setMenu(false)}>Close</button>
        </div>
        {nav}
        <div className="rail-foot">
          <span className="avatar" aria-hidden="true">{me.userid.slice(0, 1).toUpperCase()}</span>
          <div className="who"><strong>{me.userid}</strong></div>
          <button type="button" onClick={signOut}>Sign out</button>
        </div>
      </dialog>
      <dialog ref={paletteRef} className="palette" aria-label="Search" onClose={() => setPalette(false)}>
        <form onSubmit={goSearch}>
          <label className="field-label" htmlFor="palette-q">Search this workspace</label>
          <input
            id="palette-q"
            type="search"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search pages, records, and files"
          />
        </form>
        {items.map((item) => (
          <Link key={item.href} href={item.href} onClick={() => setPalette(false)}>{item.label}</Link>
        ))}
      </dialog>
    </>
  );
}
