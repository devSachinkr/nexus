
export type ThemeMode = "dark" | "light" | "system";

export type AccentPalette =
  | "ocean"
  | "aurora"
  | "emerald"
  | "sunset"
  | "rose"
  | "arctic"
  | "amber"
  | "nexus";

export interface PaletteDefinition {
  id: AccentPalette;
  name: string;
  description: string;
  primary: string;
  secondary: string;
  highlight: string;
}

export const palettes: PaletteDefinition[] = [
  {
    id: "nexus",
    name: "NEXUS",
    description: "Signature purple and cyan",
    primary: "#A855F7",
    secondary: "#7C3AED",
    highlight: "#22D3EE",
  },
  {
    id: "ocean",
    name: "Ocean",
    description: "Blue and cyan",
    primary: "#2563EB",
    secondary: "#0891B2",
    highlight: "#67E8F9",
  },
  {
    id: "aurora",
    name: "Aurora",
    description: "Purple and cyan",
    primary: "#7C3AED",
    secondary: "#A855F7",
    highlight: "#22D3EE",
  },
  {
    id: "emerald",
    name: "Emerald",
    description: "Green and mint",
    primary: "#059669",
    secondary: "#10B981",
    highlight: "#6EE7B7",
  },
  {
    id: "sunset",
    name: "Sunset",
    description: "Orange and amber",
    primary: "#EA580C",
    secondary: "#F97316",
    highlight: "#FDBA74",
  },
  {
    id: "rose",
    name: "Rose",
    description: "Pink and rose",
    primary: "#E11D48",
    secondary: "#F43F5E",
    highlight: "#FDA4AF",
  },
  {
    id: "arctic",
    name: "Arctic",
    description: "Blue and ice",
    primary: "#1D4ED8",
    secondary: "#0284C7",
    highlight: "#BAE6FD",
  },
  {
    id: "amber",
    name: "Amber",
    description: "Gold and warm amber",
    primary: "#B45309",
    secondary: "#D97706",
    highlight: "#FCD34D",
  },
];

export interface ThemePreferences {
  mode: ThemeMode;
  accent: AccentPalette;
}

export const DEFAULT_THEME: ThemePreferences = {
  mode: "dark",
  accent: "nexus",
};

export const THEME_STORAGE_KEY = "nexus-theme-preferences";
