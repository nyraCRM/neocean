"use client";

import { AppShell } from "@astryxdesign/core/AppShell";
import { Avatar } from "@astryxdesign/core/Avatar";
import { Button } from "@astryxdesign/core/Button";
import { Dialog, DialogHeader } from "@astryxdesign/core/Dialog";
import {
  DropdownMenu,
  DropdownMenuDivider,
  DropdownMenuItem,
} from "@astryxdesign/core/DropdownMenu";
import { HStack } from "@astryxdesign/core/HStack";
import { Icon } from "@astryxdesign/core/Icon";
import { Link } from "@astryxdesign/core/Link";
import { List, ListItem } from "@astryxdesign/core/List";
import {
  SideNav,
  SideNavHeading,
  SideNavItem,
  SideNavSection,
} from "@astryxdesign/core/SideNav";
import { Skeleton } from "@astryxdesign/core/Skeleton";
import { Text } from "@astryxdesign/core/Text";
import { TextInput } from "@astryxdesign/core/TextInput";
import { TreeList, type TreeListItemData } from "@astryxdesign/core/TreeList";
import { VStack } from "@astryxdesign/core/VStack";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { FormEvent, useEffect, useState, useSyncExternalStore } from "react";
import { CogIcon, FolderIcon, KeyIcon, ObjectIcon, UserIcon, UsersIcon } from "@/components/Icons";
import { api, Me, objectHref, Space } from "@/lib/api";

type TreeNode = { object_type: string; id: string; title: string; children: TreeNode[] };
type SpaceTree = { space: Space; tree: TreeNode[] };

const NAV = [
  { href: "/", label: "Search", group: "Workspace", icon: "search" as const },
  { href: "/browse", label: "Browse", group: "Workspace", icon: FolderIcon },
  { href: "/spaces", label: "Spaces", group: "Workspace", icon: "viewColumns" as const, admin: true },
  { href: "/keys", label: "API Keys", group: "Developer", icon: KeyIcon, admin: true },
] as const;

const SETTINGS_NAV = [
  { href: "/settings/profile", label: "Profile", group: "Account", icon: UserIcon },
  { href: "/settings", label: "General", group: "Settings", icon: CogIcon },
  { href: "/settings/logs", label: "Logs", group: "Settings", icon: "clock" as const },
  { href: "/settings/team", label: "Team", group: "Settings", icon: UsersIcon, admin: true },
] as const;

function navCurrent(href: string, pathname: string) {
  if (href === "/") return pathname === "/";
  if (href === "/browse") {
    return ["/browse", "/pages", "/records", "/databases", "/files"].some(
      (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
    );
  }
  if (href === "/settings") return pathname === "/settings" || pathname === "/admin/rewrite";
  if (href === "/settings/logs") return pathname === "/settings/logs" || pathname === "/audit";
  if (href === "/settings/profile") return pathname === "/settings/profile" || pathname === "/admin/account";
  if (href === "/settings/team") return pathname === "/settings/team" || pathname === "/admin/members";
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
      label: node.title,
      href,
      startContent: <ObjectIcon type={node.object_type} size="sm" color="secondary" />,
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
  const settings = pathname.startsWith("/settings") || pathname.startsWith("/admin") || pathname === "/audit";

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
      <VStack padding={6} gap={4}>
        <Link className="skip" href="#content">Skip to content</Link>
        <Skeleton width={160} height={24} />
        <Skeleton width="100%" height={40} />
        <Skeleton width="100%" height={180} />
      </VStack>
    );
  }

  const items = NAV.filter((item) => !("admin" in item && item.admin) || me.is_admin);
  const settingsItems = SETTINGS_NAV.filter((item) => !("admin" in item && item.admin) || me.is_admin);
  const groups = ["Workspace", "Developer"] as const;
  const settingGroups = ["Account", "Settings"] as const;
  const displayName = me.full_name?.trim() || me.userid;

  const nav = settings ? (
    <>
      <SideNavItem label="Back to workspace" href="/" icon="chevronLeft" />
      {settingGroups.map((group) => {
        const groupItems = settingsItems.filter((item) => item.group === group);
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
      <SideNavSection title="Spaces">
        {trees.map(({ space, tree }) => (
          <SideNavItem
            key={space.id}
            label={space.name || "Untitled space"}
            href={`/browse/${space.id}`}
            icon={FolderIcon}
            isSelected={pathname === `/browse/${space.id}`}
            collapsible={tree.length ? { defaultIsCollapsed: false } : false}
          >
            {tree.length ? (
              <TreeList items={toTreeItems(tree, pathname)} density="compact" variant="noGuides" aria-label={space.name || "Space"} />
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
              <HStack gap={2} vAlign="center" hAlign="between" width="100%">
                <Link href="/settings/profile">
                  <HStack gap={2} vAlign="center">
                    <Avatar name={displayName} size="sm" tooltip={false} />
                    <VStack gap={0}>
                      <Text weight="medium">{displayName}</Text>
                      <Text color="secondary" type="supporting">{me.email?.trim() || me.userid}</Text>
                    </VStack>
                  </HStack>
                </Link>
                <DropdownMenu
                  placement="above"
                  alignment="end"
                  hasChevron={false}
                  button={{
                    label: "Settings",
                    tooltip: "Settings & Profile",
                    variant: "ghost",
                    size: "sm",
                    isIconOnly: true,
                    icon: <Icon icon={CogIcon} size="sm" />,
                  }}
                >
                  <DropdownMenuItem
                    label="Profile"
                    icon={<Icon icon={UserIcon} size="sm" />}
                    href="/settings/profile"
                  />
                  <DropdownMenuItem
                    label="Logs"
                    icon={<Icon icon="clock" size="sm" />}
                    href="/settings/logs"
                  />
                  <DropdownMenuItem
                    label="Settings"
                    icon={<Icon icon={CogIcon} size="sm" />}
                    href="/settings"
                  />
                  <DropdownMenuDivider />
                  <DropdownMenuItem label="Sign out" onClick={signOut} />
                </DropdownMenu>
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
          <List hasDividers>
            {items.map((item) => (
              <ListItem
                key={item.href}
                href={item.href}
                label={item.label}
                startContent={<Icon icon={item.icon} size="sm" color="secondary" />}
                endContent={<Icon icon="chevronRight" size="sm" color="secondary" />}
                onClick={() => setPalette(false)}
              />
            ))}
            <ListItem
              href="/settings/logs"
              label="Logs"
              startContent={<Icon icon="clock" size="sm" color="secondary" />}
              endContent={<Icon icon="chevronRight" size="sm" color="secondary" />}
              onClick={() => setPalette(false)}
            />
            <ListItem
              href="/settings"
              label="Settings"
              startContent={<Icon icon={CogIcon} size="sm" color="secondary" />}
              endContent={<Icon icon="chevronRight" size="sm" color="secondary" />}
              onClick={() => setPalette(false)}
            />
          </List>
        </VStack>
      </Dialog>
    </>
  );
}
