"use client";

import { AppShell } from "@astryxdesign/core/AppShell";
import { Avatar } from "@astryxdesign/core/Avatar";
import { Button } from "@astryxdesign/core/Button";
import { Dialog, DialogHeader } from "@astryxdesign/core/Dialog";
import { HStack } from "@astryxdesign/core/HStack";
import { Icon } from "@astryxdesign/core/Icon";
import { Link } from "@astryxdesign/core/Link";
import {
  SideNav,
  SideNavHeading,
  SideNavItem,
  SideNavSection,
} from "@astryxdesign/core/SideNav";
import { Text } from "@astryxdesign/core/Text";
import { TextInput } from "@astryxdesign/core/TextInput";
import { TreeList, type TreeListItemData } from "@astryxdesign/core/TreeList";
import { VStack } from "@astryxdesign/core/VStack";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { FormEvent, useEffect, useState, useSyncExternalStore } from "react";
import { api, Me, objectHref, Space } from "@/lib/api";

type TreeNode = { object_type: string; id: string; title: string; children: TreeNode[] };
type SpaceTree = { space: Space; tree: TreeNode[] };

const NAV = [
  { href: "/", label: "Search", group: "Workspace", icon: "search" as const },
  { href: "/browse", label: "Browse", group: "Workspace", icon: "viewColumns" as const },
  { href: "/audit", label: "Audit", group: "Workspace", icon: "clock" as const },
  { href: "/keys", label: "API Keys", group: "Developer", icon: "copy" as const, admin: true },
  { href: "/admin", label: "Settings", group: "Developer", icon: "wrench" as const, admin: true },
] as const;

const SETTINGS_NAV = [
  { href: "/admin", label: "Spaces", group: "Organization", icon: "viewColumns" as const },
  { href: "/admin/members", label: "Team", group: "Organization", icon: "menu" as const },
  { href: "/admin/rewrite", label: "Rewrite", group: "Organization", icon: "search" as const },
  { href: "/admin/account", label: "Account", group: "Personal", icon: "wrench" as const },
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

function toTreeItems(nodes: TreeNode[], pathname: string): TreeListItemData[] {
  return nodes.map((node) => {
    const href = objectHref(node.object_type, node.id);
    return {
      id: node.id,
      label: node.object_type === "database" ? `Table · ${node.title}` : node.title,
      href,
      isSelected: pathname === href || pathname.startsWith(`${href}/`),
      children: node.children.length ? toTreeItems(node.children, pathname) : undefined,
    };
  });
}

export function Shell({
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
    if (!me) return;
    const timer = window.setTimeout(() => {
      const box = (el: Element | null) => {
        if (!el) return null;
        const r = el.getBoundingClientRect();
        return { left: Math.round(r.left), right: Math.round(r.right), width: Math.round(r.width), top: Math.round(r.top), bottom: Math.round(r.bottom) };
      };
      const nav = document.querySelector("nav");
      const content = document.getElementById("content");
      const h1 = document.querySelector("h1");
      const table = document.querySelector("table");
      const form = document.querySelector("#content form");
      const searchInput = document.querySelector("#search-form input");
      const searchBtn = [...document.querySelectorAll("button")].find((b) => (b.textContent || "").includes("Search the workspace")) || null;
      const footer = nav?.querySelector("button[aria-label='Collapse sidebar'], button[aria-label='Expand sidebar']")?.parentElement || null;
      const wrap = table?.closest("[data-container-corner]") || table?.parentElement || null;
      const wrapStyle = wrap ? getComputedStyle(wrap) : null;
      const saveBtn = [...document.querySelectorAll("button")].find((b) => (b.textContent || "").includes("Save name")) || null;
      // #region agent log
      fetch("http://127.0.0.1:7336/ingest/a0899fb4-fa5b-4850-b6ea-e47f782d8441",{method:"POST",headers:{"Content-Type":"application/json","X-Debug-Session-Id":"a9e918"},body:JSON.stringify({sessionId:"a9e918",runId:"post-fix",hypothesisId:"A-F",location:"Shell.tsx:layout",message:"layout boxes",data:{path:location.pathname,vw:window.innerWidth,vh:window.innerHeight,nav:box(nav),content:box(content),h1:box(h1),table:box(table),form:box(form),searchInput:box(searchInput),searchBtn:box(searchBtn),footer:box(footer),wrap:box(wrap),wrapMargin: wrapStyle ? {left: wrapStyle.marginLeft, right: wrapStyle.marginRight} : null,saveBtn:box(saveBtn),shellTitle:(content?.firstElementChild?.textContent||"").trim(),h1Text:(h1?.textContent||"").trim(),tableVsTitle: h1 && table ? Math.round(h1.getBoundingClientRect().left - table.getBoundingClientRect().left) : null,tableRightGap: table ? Math.round(window.innerWidth - table.getBoundingClientRect().right) : null,contentRightGap: content ? Math.round(window.innerWidth - content.getBoundingClientRect().right) : null,searchStacked: searchInput && searchBtn ? searchBtn.getBoundingClientRect().top > searchInput.getBoundingClientRect().bottom - 1 : null,searchFieldWidth: searchInput ? Math.round((searchInput.closest(".astryx-field") || searchInput).getBoundingClientRect().width) : null,tableOverflow: table ? Math.round(table.getBoundingClientRect().right - window.innerWidth) : null},timestamp:Date.now()})}).catch(()=>{});
      // #endregion
      // #region agent log
      const actionLabels = [...document.querySelectorAll("table button span[dir='ltr']")].map((el) => ({ text: (el.textContent || "").trim(), clientWidth: el.clientWidth, scrollWidth: el.scrollWidth, clipped: el.scrollWidth > el.clientWidth + 1 }));
      fetch("http://127.0.0.1:7336/ingest/a0899fb4-fa5b-4850-b6ea-e47f782d8441",{method:"POST",headers:{"Content-Type":"application/json","X-Debug-Session-Id":"a9e918"},body:JSON.stringify({sessionId:"a9e918",runId:"post-fix",hypothesisId:"J",location:"Shell.tsx:actionLabels",message:"table action label clip",data:{path:location.pathname,wrapWidth: wrap ? Math.round(wrap.getBoundingClientRect().width) : null,contentWidth: content ? Math.round(content.getBoundingClientRect().width) : null,actionLabels},timestamp:Date.now()})}).catch(()=>{});
      // #endregion
      // #region agent log
      const textBox = (el: Element | null) => {
        if (!el) return null;
        const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
        let node: Node | null;
        while ((node = walker.nextNode())) {
          if ((node.textContent || "").trim()) {
            const range = document.createRange();
            range.selectNodeContents(node);
            const r = range.getBoundingClientRect();
            return { text: (node.textContent || "").trim().slice(0, 40), left: Math.round(r.left), right: Math.round(r.right) };
          }
        }
        return null;
      };
      const firstHeader = document.querySelector("table th");
      const firstCell = document.querySelector("table tbody td");
      const lastAction = document.querySelector("table tbody tr td:last-child button, table tbody tr td:last-child input");
      fetch("http://127.0.0.1:7336/ingest/a0899fb4-fa5b-4850-b6ea-e47f782d8441",{method:"POST",headers:{"Content-Type":"application/json","X-Debug-Session-Id":"a9e918"},body:JSON.stringify({sessionId:"a9e918",runId:"post-fix",hypothesisId:"K",location:"Shell.tsx:textAlign",message:"heading vs table text",data:{path:location.pathname,h1Text:textBox(h1),firstHeaderText:textBox(firstHeader),firstCellText:textBox(firstCell),h1VsHeader: h1 && firstHeader && textBox(h1) && textBox(firstHeader) ? textBox(firstHeader)!.left - textBox(h1)!.left : null,lastActionRight: lastAction ? Math.round(lastAction.getBoundingClientRect().right) : null,contentRight: content ? Math.round(content.getBoundingClientRect().right) : null},timestamp:Date.now()})}).catch(()=>{});
      // #endregion
    }, 500);
    return () => window.clearTimeout(timer);
  }, [me, pathname]);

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

  function goSearch(event: FormEvent) {
    event.preventDefault();
    const q = query.trim();
    setPalette(false);
    router.push(q ? `/?q=${encodeURIComponent(q)}` : "/");
  }

  if (!me) {
    return (
      <VStack padding={6} gap={3}>
        <Link className="skip" href="#content">Skip to content</Link>
        <Text color="secondary" as="p">Loading</Text>
      </VStack>
    );
  }

  const items = NAV.filter((item) => !("admin" in item && item.admin) || me.is_admin);
  const groups = ["Workspace", "Developer"] as const;
  const settingGroups = ["Organization", "Personal"] as const;

  const nav = settings ? (
    <>
      <SideNavItem label="Settings" href="/" icon="chevronLeft" />
      {settingGroups.map((group) => (
        <SideNavSection key={group} title={group}>
          {SETTINGS_NAV.filter((item) => item.group === group).map((item) => (
            <SideNavItem
              key={item.href}
              label={item.label}
              href={item.href}
              icon={item.icon}
              isSelected={navCurrent(item.href, pathname)}
            />
          ))}
        </SideNavSection>
      ))}
    </>
  ) : (
    <>
      {groups.map((group) => {
        const groupItems = items.filter((item) => item.group === group);
        if (!groupItems.length) return null;
        return (
          <SideNavSection key={group} title={group}>
            {groupItems.map((item) => (
              <SideNavItem
                key={item.href}
                label={item.label}
                href={item.href}
                icon={item.icon}
                isSelected={navCurrent(item.href, pathname)}
              />
            ))}
          </SideNavSection>
        );
      })}
      <SideNavSection title="Neocean">
        {trees.map(({ space, tree }) => (
          <SideNavItem
            key={space.id}
            label={space.name || "Untitled space"}
            href={`/browse/${space.id}`}
            isSelected={pathname === `/browse/${space.id}`}
            collapsible={tree.length ? { defaultIsCollapsed: false } : false}
          >
            {tree.length ? (
              <TreeList items={toTreeItems(tree, pathname)} density="compact" variant="noGuides" />
            ) : (
              <Text color="secondary" type="supporting">No pages in this space.</Text>
            )}
          </SideNavItem>
        ))}
      </SideNavSection>
    </>
  );

  return (
    <>
      <AppShell
        variant="surface"
        contentPadding={4}
        sideNav={
          <SideNav
            collapsible={{
              isCollapsed: collapsed,
              onCollapsedChange: setRailCollapsed,
              hasButton: true,
              buttonLabel: collapsed ? "Expand sidebar" : "Collapse sidebar",
            }}
            header={
              <SideNavHeading
                heading="Neocean"
                headingHref="/"
                icon={<Image src="/logo.png" alt="" width={28} height={28} />}
              />
            }
            topContent={
              <Button
                label="Search…"
                variant="secondary"
                icon={<Icon icon="search" />}
                endContent={<Text type="supporting">⌘K</Text>}
                onClick={() => setPalette(true)}
              />
            }
            footer={
              <HStack gap={2} vAlign="center">
                <Avatar name={me.userid} size="sm" tooltip={false} />
                <VStack gap={0}>
                  <Text weight="medium">{me.userid}</Text>
                  <Button label="Sign out" variant="ghost" size="sm" onClick={signOut} />
                </VStack>
              </HStack>
            }
          >
            {nav}
          </SideNav>
        }
      >
        <VStack gap={4} id="content">
          {action ? <HStack hAlign="end" vAlign="center" gap={3}>{action}</HStack> : null}
          {children}
        </VStack>
      </AppShell>
      <Dialog isOpen={palette} onOpenChange={setPalette} purpose="form">
        <DialogHeader title="Search this workspace" onOpenChange={setPalette} />
        <VStack gap={3} padding={4}>
          <form onSubmit={goSearch}>
            <TextInput
              label="Search"
              type="search"
              value={query}
              onChange={setQuery}
              placeholder="Search pages, records, and files"
              hasAutoFocus
            />
          </form>
          {items.map((item) => (
            <Link key={item.href} href={item.href} onClick={() => setPalette(false)}>
              {item.label}
            </Link>
          ))}
        </VStack>
      </Dialog>
    </>
  );
}
