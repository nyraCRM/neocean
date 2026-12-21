"use client";

import { LinkProvider } from "@astryxdesign/core/Link";
import { Theme } from "@astryxdesign/core/theme";
import Link from "next/link";
import { neoceanTheme } from "@/themes/neocean";
import "@/themes/neocean.css";

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <Theme theme={neoceanTheme} mode="light">
      <LinkProvider component={Link}>{children}</LinkProvider>
    </Theme>
  );
}
