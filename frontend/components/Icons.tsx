"use client";

import { Icon } from "@astryxdesign/core/Icon";
import type { SVGProps } from "react";

type SvgProps = SVGProps<SVGSVGElement>;

export function FolderIcon(props: SvgProps) {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" {...props}>
      <path d="M2 4.5A1.5 1.5 0 0 1 3.5 3H6.2a1.5 1.5 0 0 1 1.15.54l.65.78c.28.34.7.53 1.15.53H12.5A1.5 1.5 0 0 1 14 6.35V11.5A1.5 1.5 0 0 1 12.5 13h-9A1.5 1.5 0 0 1 2 11.5v-7Z" />
    </svg>
  );
}

export function DocumentIcon(props: SvgProps) {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" {...props}>
      <path d="M4 2.5h5.2L12.5 5.8V13.5h-8.5v-11Z" />
      <path d="M9 2.5V6h3.5" />
      <path d="M6 8.5h4M6 11h3" />
    </svg>
  );
}

export function TableIcon(props: SvgProps) {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" {...props}>
      <rect x="2" y="3" width="12" height="10" rx="1.5" />
      <path d="M2 6.5h12M6 6.5V13M10 6.5V13" />
    </svg>
  );
}

export function RecordIcon(props: SvgProps) {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" {...props}>
      <rect x="2.5" y="3" width="11" height="10" rx="1.5" />
      <path d="M5 6.5h6M5 9.5h4" />
    </svg>
  );
}

export function FileIcon(props: SvgProps) {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" {...props}>
      <path d="M4 2.5h5.2L12.5 5.8V13.5h-8.5v-11Z" />
      <path d="M9 2.5V6h3.5" />
    </svg>
  );
}

export function KeyIcon(props: SvgProps) {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" {...props}>
      <circle cx="5.5" cy="8" r="2.75" />
      <path d="M8.25 8H14M11.5 8v2M13.5 8v1.5" />
    </svg>
  );
}

export function UsersIcon(props: SvgProps) {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" {...props}>
      <circle cx="6" cy="5.5" r="2" />
      <path d="M2.5 13a3.5 3.5 0 0 1 7 0" />
      <circle cx="11" cy="6" r="1.5" />
      <path d="M10.5 13a3 3 0 0 1 3.5-2.5" />
    </svg>
  );
}

export function PlusIcon(props: SvgProps) {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" {...props}>
      <path d="M8 3.25v9.5M3.25 8h9.5" />
    </svg>
  );
}

export function PencilIcon(props: SvgProps) {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" {...props}>
      <path d="M11.35 2.65a1.5 1.5 0 0 1 2.12 2.12L5.7 12.54 2.5 13.5l.96-3.2 7.89-7.65Z" />
    </svg>
  );
}

export function CogIcon(props: SvgProps) {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" {...props}>
      <circle cx="8" cy="8" r="2.25" />
      <path d="M8 2.25v1.4M8 12.35v1.4M2.25 8h1.4M12.35 8h1.4M3.93 3.93l1 1M11.07 11.07l1 1M12.07 3.93l-1 1M4.93 11.07l-1 1" />
    </svg>
  );
}

export function UserIcon(props: SvgProps) {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" {...props}>
      <circle cx="8" cy="5.5" r="2.5" />
      <path d="M3.25 13.25a4.75 4.75 0 0 1 9.5 0" />
    </svg>
  );
}

export function objectIconComponent(type: string) {
  switch (type) {
    case "space":
      return FolderIcon;
    case "database":
      return TableIcon;
    case "record":
      return RecordIcon;
    case "file":
      return FileIcon;
    case "page":
    default:
      return DocumentIcon;
  }
}

export function ObjectIcon({
  type,
  size = "sm",
  color = "secondary",
}: {
  type: string;
  size?: "xsm" | "sm" | "md" | "lg";
  color?: "primary" | "secondary" | "accent" | "inherit";
}) {
  return <Icon icon={objectIconComponent(type)} size={size} color={color} />;
}
