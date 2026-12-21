import { defineTheme } from "@astryxdesign/core/theme";
import { neutralTheme } from "@astryxdesign/theme-neutral";

export const colorModes = ["light"] as const;

export const neoceanTheme = defineTheme({
  name: "neocean",
  extends: neutralTheme,
  typography: {
    scale: { base: 14, ratio: 1.2 },
    body: { family: "var(--font-geist-sans)", fallbacks: "ui-sans-serif, system-ui, sans-serif" },
    heading: { family: "var(--font-geist-sans)", fallbacks: "ui-sans-serif, system-ui, sans-serif", weights: { 3: "semibold", 4: "semibold" } },
    code: { family: "var(--font-geist-mono)", fallbacks: "ui-monospace, Menlo, Consolas, monospace" },
  },
  tokens: {
    "--color-accent": "#e25f50",
    "--color-background-body": "#ffffff",
    "--color-background-surface": "#ffffff",
    "--color-background-muted": "#f5f5f5",
    "--color-text-primary": "#091120",
    "--color-text-secondary": "#5b6472",
    "--color-border": "#ededed",
    "--color-border-emphasized": "#dcdde0",
  },
  components: {
    "side-nav": {
      base: { backgroundColor: "#f5f5f5", width: "240px" },
    },
    "side-nav-item": {
      selected: { backgroundColor: "#fff4f2", color: "#c24132" },
    },
    button: {
      "variant:primary": { backgroundColor: "#091120", color: "#ffffff" },
    },
  },
});

export default neoceanTheme;
