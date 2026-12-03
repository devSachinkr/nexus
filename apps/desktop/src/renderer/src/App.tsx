import { useCallback, useEffect, useState } from "react";

import type { ModelReference } from "./types/model";
import { getModelKey } from "./types/model";

import Sidebar from "./components/Sidebar";
import SettingsPanel from "./components/SettingsPanel";
import ChatContainer from "./components/chat/ChatContainer";
import HardwareDashboard from "./components/HardwareDashboard";

import { workspaces, type WorkspaceId } from "./config/workspaces";

import {
  createSession,
  getSessions,
  renameSession,
  deleteSession,
  type Session,
} from "./sessions/sessionStore";

import {
  getThemePreferences,
  updateThemePreferences,
  applyTheme,
} from "./config/themeStore";

import type { ThemePreferences } from "./config/themes";

function App() {
  const [version, setVersion] = useState("Loading...");

  const [activeWorkspace, setActiveWorkspace] =
    useState<WorkspaceId>("general-ai");

  const [sessions, setSessions] = useState<Session[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);

  const [themePreferences, setThemePreferences] =
    useState<ThemePreferences>(getThemePreferences);

  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isHardwareDashboardOpen, setIsHardwareDashboardOpen] = useState(false);
  const [activeDownload, setActiveDownload] = useState<ModelPullProgress | null>(null);

  // App-level subscription keeps download status visible across navigation.
  useEffect(() => {
    return window.nexus.providers.onPullProgress((progress) => {
      if (progress.status === "completed" || progress.status === "failed" || progress.status === "cancelled") {
        setActiveDownload(null);
        return;
      }
      setActiveDownload(progress);
    });
  }, []);

  // =========================================
  // UNIVERSAL MODEL HUB STATE
  // =========================================

  const [providerIds, setProviderIds] = useState<string[]>([]);
  const [providerHealth, setProviderHealth] = useState<ProviderHealth[]>([]);
  const [models, setModels] = useState<AIModel[]>([]);

  const [selectedModel, setSelectedModel] = useState<ModelReference | null>(
    null,
  );

  const [isProviderLoading, setIsProviderLoading] = useState(true);

  const currentWorkspace = workspaces.find(
    (workspace) => workspace.id === activeWorkspace,
  )!;

  const activeSession = sessions.find(
    (session) => session.id === activeSessionId,
  );

  // =========================================
  // SELECTED MODEL & PROVIDER
  // =========================================

  const selectedModelData = models.find(
    (model) =>
      selectedModel !== null &&
      getModelKey(model) === getModelKey(selectedModel),
  );

  const selectedProviderId = selectedModel?.providerId ?? "";

  const selectedProviderHealth = providerHealth.find(
    (provider) => provider.providerId === selectedProviderId,
  );

  const isSelectedProviderConnected =
    selectedProviderHealth?.status === "connected";

  const isAnyProviderConnected = providerHealth.some(
    (provider) => provider.status === "connected",
  );

  // =========================================
  // PROVIDER DISCOVERY
  // =========================================

  const refreshProviders = useCallback(async () => {
    setIsProviderLoading(true);

    try {
      const registeredProviders = await window.nexus.providers.list();

      setProviderIds(registeredProviders);

      const healthResults = await Promise.all(
        registeredProviders.map(async (providerId) => {
          try {
            return await window.nexus.providers.checkHealth(providerId);
          } catch (error) {
            return {
              providerId,
              status: "error" as const,
              checkedAt: Date.now(),
              error:
                error instanceof Error
                  ? error.message
                  : "Unable to check provider health.",
            };
          }
        }),
      );

      setProviderHealth(healthResults);

      const modelResults = await Promise.all(
        registeredProviders.map(async (providerId) => {
          try {
            return await window.nexus.providers.getModels(providerId);
          } catch {
            return [];
          }
        }),
      );

      const discoveredModels = modelResults.flat();

      setModels(discoveredModels);

      // Preserve the previous provider + model combination.
      // If unavailable, select the first discovered model.

      setSelectedModel((previousModel) => {
        const matchingModel = discoveredModels.find(
          (model) =>
            previousModel !== null &&
            getModelKey(model) === getModelKey(previousModel),
        );

        if (matchingModel) {
          return {
            providerId: matchingModel.providerId,
            modelId: matchingModel.modelId,
          };
        }

        const firstModel = discoveredModels[0];

        return firstModel
          ? {
              providerId: firstModel.providerId,
              modelId: firstModel.modelId,
            }
          : null;
      });
    } catch (error) {
      console.error("[NEXUS] Provider discovery failed:", error);

      setProviderIds([]);
      setProviderHealth([]);
      setModels([]);
      setSelectedModel(null);
    } finally {
      setIsProviderLoading(false);
    }
  }, []);

  // =========================================
  // INITIALIZATION
  // =========================================

  useEffect(() => {
    window.nexus
      .getAppVersion()
      .then(setVersion)
      .catch(() => setVersion("Unavailable"));

    const savedSessions = getSessions();

    setSessions(savedSessions);

    void refreshProviders();

    if (savedSessions.length > 0) {
      setActiveSessionId(savedSessions[0].id);
      setActiveWorkspace(savedSessions[0].workspaceId);
    }
  }, [refreshProviders]);

  // =========================================
  // THEME MANAGEMENT
  // =========================================

  useEffect(() => {
    applyTheme(themePreferences);

    const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");

    const handleSystemThemeChange = () => {
      if (themePreferences.mode === "system") {
        applyTheme(themePreferences);
      }
    };

    mediaQuery.addEventListener("change", handleSystemThemeChange);

    return () => {
      mediaQuery.removeEventListener("change", handleSystemThemeChange);
    };
  }, [themePreferences]);

  // =========================================
  // SESSION MANAGEMENT
  // =========================================

  const handleCreateSession = () => {
    const newSession = createSession(activeWorkspace);

    setSessions((previousSessions) => [newSession, ...previousSessions]);

    setActiveSessionId(newSession.id);
  };

  const handleSelectSession = (sessionId: string) => {
    const selectedSession = sessions.find(
      (session) => session.id === sessionId,
    );

    if (!selectedSession) return;

    setActiveSessionId(sessionId);
    setActiveWorkspace(selectedSession.workspaceId);
  };

  const handleRenameSession = (sessionId: string, newTitle: string) => {
    const updatedSessions = renameSession(sessionId, newTitle);
    setSessions(updatedSessions);
  };

  const handleDeleteSession = (sessionId: string) => {
    const session = sessions.find((item) => item.id === sessionId);

    if (!session) return;

    const confirmed = window.confirm(
      `Are you sure you want to delete "${session.title}"?`,
    );

    if (!confirmed) return;

    const updatedSessions = deleteSession(sessionId);

    setSessions(updatedSessions);

    if (activeSessionId === sessionId) {
      const nextSession = updatedSessions.find(
        (item) => item.workspaceId === activeWorkspace,
      );

      setActiveSessionId(nextSession?.id ?? null);
    }
  };

  const handleWorkspaceChange = (workspaceId: WorkspaceId) => {
    setActiveWorkspace(workspaceId);

    const workspaceSession = sessions.find(
      (session) => session.workspaceId === workspaceId,
    );

    setActiveSessionId(workspaceSession?.id ?? null);
  };

  // =========================================
  // THEME HANDLER
  // =========================================

  const handleThemeChange = (preferences: ThemePreferences) => {
    updateThemePreferences(preferences);
    setThemePreferences(preferences);
  };

  // =========================================
  // MODEL SELECTION HANDLER
  // =========================================

  const handleModelChange = (model: ModelReference) => {
    const exists = models.some(
      (availableModel) => getModelKey(availableModel) === getModelKey(model),
    );

    if (!exists) return;

    setSelectedModel({
      providerId: model.providerId,
      modelId: model.modelId,
    });
  };

  // =========================================
  // RENDER
  // =========================================

  return (
    <main className="nexus-app">
      {/* LEFT SIDEBAR */}

      <Sidebar
        activeWorkspace={activeWorkspace}
        onWorkspaceChange={handleWorkspaceChange}
        sessions={sessions}
        activeSessionId={activeSessionId}
        onCreateSession={handleCreateSession}
        onSelectSession={handleSelectSession}
        onRenameSession={handleRenameSession}
        onDeleteSession={handleDeleteSession}
        onOpenSettings={() => setIsSettingsOpen(true)}
        onOpenHardware={() => setIsHardwareDashboardOpen(true)}
        isHardwareActive={isHardwareDashboardOpen}
      />

      {/* MAIN CONTENT */}

      <section className="main-area">
        <header className="topbar">
          <div className="breadcrumb">
            <span>Workspace</span>
            <span className="breadcrumb-divider">/</span>
            <strong>{currentWorkspace.name}</strong>
          </div>

          {activeDownload && (
            <div className="nexus-global-download" role="status" aria-live="polite">
              <div className="nexus-global-download__meta">
                <span className="nexus-global-download__name">↓ {activeDownload.model.modelId}</span>
                <strong>
                  {activeDownload.totalBytes && activeDownload.completedBytes !== undefined
                    ? `${Math.min(100, Math.round((activeDownload.completedBytes / activeDownload.totalBytes) * 100))}%`
                    : activeDownload.status === "verifying" ? "Verifying" : "Downloading"}
                </strong>
              </div>
              <div className="nexus-global-download__track">
                <div className="nexus-global-download__fill" style={{
                  width: activeDownload.totalBytes && activeDownload.completedBytes !== undefined
                    ? `${Math.min(100, Math.max(0, (activeDownload.completedBytes / activeDownload.totalBytes) * 100))}%`
                    : "35%",
                }} />
              </div>
              <button
                type="button"
                className="nexus-global-download__cancel"
                onClick={() => void window.nexus.providers.cancelPull({
                  operationId: activeDownload.operationId,
                  model: activeDownload.model,
                })}
                title="Cancel model download"
              >
                Cancel
              </button>
            </div>
          )}

          <div className="topbar-actions">
            <div className="connection-status">
              <span
                className="status-dot"
                style={{
                  background: isProviderLoading
                    ? "#EAB308"
                    : isAnyProviderConnected
                      ? "#22C55E"
                      : "#EF4444",
                }}
              />

              {isProviderLoading
                ? "Checking AI providers..."
                : isAnyProviderConnected
                  ? `${providerHealth.filter((provider) => provider.status === "connected").length} provider(s) connected`
                  : "No AI provider connected"}
            </div>

            <div className="version-tag">v{version}</div>
          </div>
        </header>

        {/* SESSION-AWARE WORKSPACE CONTENT */}

        <div
          className={`main-content ${
            activeSessionId ? "main-content--chat" : ""
          }`}
        >
          {isHardwareDashboardOpen && (
            <HardwareDashboard onClose={() => setIsHardwareDashboardOpen(false)} />
          )}

          <div style={{ display: isHardwareDashboardOpen ? "none" : "block", height: "100%" }}>
          {activeSessionId ? (
            <ChatContainer
              sessionId={activeSessionId}
              workspaceId={activeSession?.workspaceId ?? activeWorkspace}
              models={models}
              providerIds={providerIds}
              selectedModel={selectedModel}
              onModelChange={handleModelChange}
              onModelsRefresh={refreshProviders}
              disabled={
                isProviderLoading ||
                !isSelectedProviderConnected ||
                models.length === 0 ||
                !selectedModel
              }
            />
          ) : (
            <div className="welcome-content">
              <div className="welcome-symbol">
                <div className="symbol-inner">N</div>
              </div>

              <p className="welcome-eyebrow">{currentWorkspace.eyebrow}</p>

              <h1>{currentWorkspace.title}</h1>

              <p className="welcome-description">{currentWorkspace.subtitle}</p>

              {activeWorkspace === "general-ai" ? (
                <div className="suggestion-grid">
                  <div className="suggestion-card">
                    <span className="suggestion-icon purple">⌘</span>

                    <div>
                      <strong>Build an application</strong>
                      <p>Create full-stack projects with AI</p>
                    </div>

                    <span className="suggestion-arrow">↗</span>
                  </div>

                  <div className="suggestion-card">
                    <span className="suggestion-icon cyan">◇</span>

                    <div>
                      <strong>Design an interface</strong>
                      <p>Explore ideas and create UI designs</p>
                    </div>

                    <span className="suggestion-arrow">↗</span>
                  </div>

                  <div className="suggestion-card">
                    <span className="suggestion-icon blue">⌘</span>

                    <div>
                      <strong>Work on a project</strong>
                      <p>Continue an existing coding project</p>
                    </div>

                    <span className="suggestion-arrow">↗</span>
                  </div>

                  <div className="suggestion-card">
                    <span className="suggestion-icon orange">▤</span>

                    <div>
                      <strong>Create a presentation</strong>
                      <p>Turn your ideas into slides</p>
                    </div>

                    <span className="suggestion-arrow">↗</span>
                  </div>
                </div>
              ) : (
                <div className="suggestion-grid">
                  <div className="suggestion-card">
                    <span className="suggestion-icon purple">
                      {currentWorkspace.icon}
                    </span>

                    <div>
                      <strong>{isHardwareDashboardOpen ? "Hardware Overview" : currentWorkspace.name}</strong>
                      <p>{currentWorkspace.description}</p>
                    </div>
                  </div>
                </div>
              )}

              {/* WELCOME COMPOSER PLACEHOLDER */}

              <div className="composer">
                <div className="composer-placeholder">
                  Create a new session to start working...
                </div>

                <div className="composer-footer">
                  <div className="composer-tools">
                    <span className="tool-button">＋</span>

                    <span className="model-indicator">
                      <span
                        className="model-dot"
                        style={{
                          background: isAnyProviderConnected
                            ? "#22C55E"
                            : "#EF4444",
                        }}
                      />

                      {isProviderLoading
                        ? "Discovering providers..."
                        : `${providerIds.length} providers · ${models.length} models`}
                    </span>
                  </div>

                  <div className="send-button">↑</div>
                </div>
              </div>

              <p className="disclaimer">
                Your workspace. Your models. Your data stays under your control.
              </p>
            </div>
          )}
          </div>
        </div>

        <footer className="main-footer">
          <span>NEXUS {version}</span>
          <span>LOCAL-FIRST BY DESIGN</span>
        </footer>
      </section>

      {/* RIGHT CONTEXT PANEL */}

      <aside className="context-panel">
        <div className="context-header">
          <h3>{currentWorkspace.contextTitle}</h3>
          <span className="panel-menu">•••</span>
        </div>

        <div className="context-block">
          <p className="context-label">ACTIVE MODEL</p>

          <button
            type="button"
            className="sidebar-link"
            onClick={() => void refreshProviders()}
            disabled={isProviderLoading}
          >
            ↻ {isProviderLoading ? "Checking..." : "Refresh AI providers"}
          </button>

          <div className="context-card">
            <div className="context-icon purple-bg">✳</div>

            <div>
              <strong>
                {isProviderLoading
                  ? "Checking providers..."
                  : isAnyProviderConnected
                    ? "AI providers available"
                    : "No provider connected"}
              </strong>

              <span>
                {isProviderLoading
                  ? "Checking provider connections..."
                  : `${providerIds.length} registered · ${models.length} models available`}
              </span>
            </div>
          </div>

          {selectedModelData && (
            <div className="context-card">
              <div className="context-icon blue-bg">◈</div>

              <div>
                <strong>{selectedModelData.displayName}</strong>
                <span>{selectedModelData.providerId} · Selected AI model</span>
              </div>
            </div>
          )}
        </div>

        <div className="context-block">
          <p className="context-label">ACTIVE SESSION</p>

          <div className="context-card">
            <div className="context-icon blue-bg">◷</div>

            <div>
              <strong>
                {sessions.find((session) => session.id === activeSessionId)
                  ?.title ?? "No session selected"}
              </strong>

              <span>
                {activeSessionId ? "Session active" : "Create a new session"}
              </span>
            </div>
          </div>
        </div>

        <div className="context-block">
          <p className="context-label">SYSTEM STATUS</p>

          <div className="system-row">
            <span>Desktop engine</span>

            <span className="system-value online">
              <span className="status-dot" /> Connected
            </span>
          </div>

          <div className="system-row">
            <span>AI runtime</span>

            <span
              className={`system-value ${
                isAnyProviderConnected ? "online" : "offline"
              }`}
            >
              {isProviderLoading
                ? "Checking..."
                : isAnyProviderConnected
                  ? "Connected"
                  : "Disconnected"}
            </span>
          </div>

          <div className="system-row">
            <span>Session storage</span>
            <span className="system-value online">SQLite</span>
          </div>
        </div>

        <div className="context-bottom">
          <div className="tip-icon">✦</div>

          <strong>Getting started</strong>

          <p>
            {activeSessionId
              ? models.length > 0
                ? "Your session is ready. Select a model and start your conversation."
                : "Connect an AI provider and discover available models."
              : "Create a new session to organize your AI workspace."}
          </p>
        </div>
      </aside>

      {/* SETTINGS */}

      {isSettingsOpen && (
        <SettingsPanel
          preferences={themePreferences}
          onThemeChange={handleThemeChange}
          onClose={() => setIsSettingsOpen(false)}
        />
      )}
    </main>
  );
}

export default App;
