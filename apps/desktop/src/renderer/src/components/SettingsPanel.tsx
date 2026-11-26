
import type { ThemePreferences, ThemeMode } from "../config/themes";
import { palettes, type AccentPalette } from "../config/themes";

interface SettingsPanelProps {
  preferences: ThemePreferences;
  onThemeChange: (preferences: ThemePreferences) => void;
  onClose: () => void;
}

const themeModes: {
  id: ThemeMode;
  name: string;
  description: string;
}[] = [
  {
    id: "dark",
    name: "Dark",
    description: "Easy on the eyes",
  },
  {
    id: "light",
    name: "Light",
    description: "Clean and bright",
  },
  {
    id: "system",
    name: "System",
    description: "Follow your device",
  },
];

export default function SettingsPanel({
  preferences,
  onThemeChange,
  onClose,
}: SettingsPanelProps) {
  const selectMode = (mode: ThemeMode) => {
    onThemeChange({ ...preferences, mode });
  };

  const selectPalette = (accent: AccentPalette) => {
    onThemeChange({ ...preferences, accent });
  };

  return (
    <div className="settings-overlay" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose();
    }}>
      <section
        className="settings-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-title"
      >
        <header className="settings-header">
          <div>
            <p className="settings-eyebrow">PREFERENCES</p>
            <h2 id="settings-title">Settings</h2>
            <p>Customize your NEXUS experience.</p>
          </div>

          <button
            type="button"
            className="settings-close"
            onClick={onClose}
            aria-label="Close settings"
          >
            ×
          </button>
        </header>

        <div className="settings-content">
          <section className="settings-section">
            <div className="settings-section-heading">
              <h3>Appearance</h3>
              <p>Choose how NEXUS looks on your device.</p>
            </div>

            <div className="theme-mode-grid">
              {themeModes.map((mode) => (
                <button
                  key={mode.id}
                  type="button"
                  className={`theme-mode-card ${
                    preferences.mode === mode.id ? "selected" : ""
                  }`}
                  onClick={() => selectMode(mode.id)}
                  aria-pressed={preferences.mode === mode.id}
                >
                  <span className={`theme-mode-icon ${mode.id}`}>
                    {mode.id === "dark" ? "◐" : mode.id === "light" ? "☀" : "▣"}
                  </span>

                  <strong>{mode.name}</strong>
                  <small>{mode.description}</small>

                  {preferences.mode === mode.id && (
                    <span className="theme-selected-indicator">✓</span>
                  )}
                </button>
              ))}
            </div>
          </section>

          <section className="settings-section">
            <div className="settings-section-heading">
              <h3>Color palette</h3>
              <p>Choose an accent color for your workspace.</p>
            </div>

            <div className="palette-grid">
              {palettes.map((palette) => (
                <button
                  key={palette.id}
                  type="button"
                  className={`palette-card ${
                    preferences.accent === palette.id ? "selected" : ""
                  }`}
                  onClick={() => selectPalette(palette.id)}
                  aria-pressed={preferences.accent === palette.id}
                >
                  <span className="palette-swatches">
                    <span style={{ background: palette.primary }} />
                    <span style={{ background: palette.secondary }} />
                    <span style={{ background: palette.highlight }} />
                  </span>

                  <span className="palette-info">
                    <strong>{palette.name}</strong>
                    <small>{palette.description}</small>
                  </span>

                  {preferences.accent === palette.id && (
                    <span className="palette-check">✓</span>
                  )}
                </button>
              ))}
            </div>
          </section>

          <div className="settings-footer">
            <span>Preferences are saved automatically.</span>
            <button type="button" onClick={onClose}>
              Done
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
