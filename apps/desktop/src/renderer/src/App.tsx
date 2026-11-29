import { useEffect, useState } from "react";

import Sidebar from "./components/Sidebar";
import SettingsPanel from "./components/SettingsPanel";
import ChatContainer from "./components/chat/ChatContainer";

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

  const [ollamaConnection, setOllamaConnection] =
    useState<OllamaConnectionResult>({
      connected: false,
    });

  const [ollamaModels, setOllamaModels] = useState<OllamaModel[]>([]);
  const [selectedModel, setSelectedModel] = useState("");
  const [isOllamaLoading, setIsOllamaLoading] = useState(true);

  const currentWorkspace = workspaces.find(
    (workspace) => workspace.id === activeWorkspace,
  )!;

  const activeSession = sessions.find(
    (session) => session.id === activeSessionId,
  );

  // =========================================
  // OLLAMA CONNECTION
  // =========================================

  const refreshOllamaStatus = async () => {
    setIsOllamaLoading(true);

    try {
      const connection = await window.nexus.ollama.checkConnection();

      setOllamaConnection(connection);

      if (connection.connected) {
        const result = await window.nexus.ollama.getModels();

        if (result.success) {
          setOllamaModels(result.models);
        } else {
          setOllamaModels([]);
        }
      } else {
        setOllamaModels([]);
      }
    } catch (error) {
      setOllamaConnection({
        connected: false,
        error:
          error instanceof Error
            ? error.message
            : "Unable to connect to Ollama",
      });

      setOllamaModels([]);
    } finally {
      setIsOllamaLoading(false);
    }
  };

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

    void refreshOllamaStatus();

    if (savedSessions.length > 0) {
      setActiveSessionId(savedSessions[0].id);
      setActiveWorkspace(savedSessions[0].workspaceId);
    }
  }, []);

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
  // MODEL SELECTION
  // =========================================

  useEffect(() => {
    if (ollamaModels.length === 0) {
      setSelectedModel("");
      return;
    }

    const selectedModelExists = ollamaModels.some(
      (model) => model.name === selectedModel,
    );

    if (!selectedModelExists) {
      setSelectedModel(ollamaModels[0].name);
    }
  }, [ollamaModels, selectedModel]);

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
      />

      {/* MAIN CONTENT */}

      <section className="main-area">
        <header className="topbar">
          <div className="breadcrumb">
            <span>Workspace</span>
            <span className="breadcrumb-divider">/</span>
            <strong>{currentWorkspace.name}</strong>
          </div>

          <div className="topbar-actions">
            <div className="connection-status">
              <span
                className="status-dot"
                style={{
                  background: isOllamaLoading
                    ? "#EAB308"
                    : ollamaConnection.connected
                      ? "#22C55E"
                      : "#EF4444",
                }}
              />

              {isOllamaLoading
                ? "Checking AI runtime..."
                : ollamaConnection.connected
                  ? "Ollama connected"
                  : "Ollama disconnected"}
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
          {activeSessionId ? (
            <ChatContainer
              sessionId={activeSessionId}
              models={ollamaModels}
              selectedModel={selectedModel}
              onModelChange={setSelectedModel}
              disabled={
                isOllamaLoading ||
                !ollamaConnection.connected ||
                ollamaModels.length === 0
              }
              workspaceId={activeSession?.workspaceId ?? activeWorkspace}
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
                      <strong>{currentWorkspace.name}</strong>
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
                          background: ollamaConnection.connected
                            ? "#22C55E"
                            : "#EF4444",
                        }}
                      />

                      {isOllamaLoading
                        ? "Checking Ollama..."
                        : ollamaConnection.connected
                          ? `Ollama · ${ollamaModels.length} models`
                          : "Local AI · Disconnected"}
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
            onClick={refreshOllamaStatus}
            disabled={isOllamaLoading}
          >
            ↻ {isOllamaLoading ? "Checking..." : "Refresh AI connection"}
          </button>

          <div className="context-card">
            <div className="context-icon purple-bg">✳</div>

            <div>
              <strong>
                {ollamaConnection.connected
                  ? `Ollama connected${
                      ollamaConnection.version
                        ? ` · v${ollamaConnection.version}`
                        : ""
                    }`
                  : isOllamaLoading
                    ? "Checking Ollama..."
                    : "Ollama disconnected"}
              </strong>

              <span>
                {isOllamaLoading
                  ? "Checking local runtime..."
                  : ollamaConnection.connected
                    ? `${ollamaModels.length} models available`
                    : "Start Ollama to connect"}
              </span>
            </div>
          </div>

          {selectedModel && (
            <div className="context-card">
              <div className="context-icon blue-bg">◈</div>

              <div>
                <strong>{selectedModel}</strong>
                <span>Selected AI model</span>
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
                ollamaConnection.connected ? "online" : "offline"
              }`}
            >
              {isOllamaLoading
                ? "Checking..."
                : ollamaConnection.connected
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
              ? ollamaModels.length > 0
                ? "Your session is ready. Select a model and start your conversation."
                : "Install an Ollama model to start your AI conversation."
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
