
import {
  DEFAULT_THEME,
  palettes,
  THEME_STORAGE_KEY,
  type ThemePreferences,
  type ThemeMode,
} from "./themes";

function isValidPreferences(value: unknown): value is ThemePreferences {
  if (!value || typeof value !== "object") return false;

  const preferences = value as Record<string, unknown>;

  return (
    ["dark", "light", "system"].includes(preferences.mode as string) &&
    palettes.some((palette) => palette.id === preferences.accent)
  );
}

export function getThemePreferences(): ThemePreferences {
  try {
    const stored = localStorage.getItem(THEME_STORAGE_KEY);

    if (!stored) return DEFAULT_THEME;

    const parsed: unknown = JSON.parse(stored);

    return isValidPreferences(parsed) ? parsed : DEFAULT_THEME;
  } catch {
    return DEFAULT_THEME;
  }
}

export function saveThemePreferences(
  preferences: ThemePreferences,
): void {
  localStorage.setItem(
    THEME_STORAGE_KEY,
    JSON.stringify(preferences),
  );
}

export function resolveThemeMode(mode: ThemeMode): "dark" | "light" {
  if (mode !== "system") return mode;

  return window.matchMedia("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light";
}

export function applyTheme(preferences: ThemePreferences): void {
  const palette = palettes.find(
    (item) => item.id === preferences.accent,
  );

  if (!palette) return;

  const root = document.documentElement;

  root.dataset.theme = resolveThemeMode(preferences.mode);

  root.style.setProperty("--accent-primary", palette.primary);
  root.style.setProperty("--accent-secondary", palette.secondary);
  root.style.setProperty("--accent-highlight", palette.highlight);
}

export function updateThemePreferences(
  preferences: ThemePreferences,
): void {
  saveThemePreferences(preferences);
  applyTheme(preferences);
}
