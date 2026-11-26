import { useEffect, useState } from "react";
import Sidebar from "./components/Sidebar";
import { workspaces, type WorkspaceId } from "./config/workspaces";

function App() {
  const [version, setVersion] = useState("Loading...");
  const [activeWorkspace, setActiveWorkspace] =
    useState<WorkspaceId>("general-ai");

  const currentWorkspace = workspaces.find(
    (workspace) => workspace.id === activeWorkspace,
  )!;

  useEffect(() => {
    window.nexus
      .getAppVersion()
      .then(setVersion)
      .catch(() => setVersion("Unavailable"));
  }, []);

  return (
    <main className="nexus-app">
      {/* LEFT SIDEBAR */}
      <Sidebar
        activeWorkspace={activeWorkspace}
        onWorkspaceChange={setActiveWorkspace}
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
              <span className="status-dot" />
              Desktop connected
            </div>
            <div className="version-tag">v{version}</div>
          </div>
        </header>

        <div className="main-content">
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

            <div className="composer">
              <div className="composer-placeholder">
                {activeWorkspace === "general-ai"
                  ? "Ask NEXUS anything, or describe what you want to build..."
                  : `${currentWorkspace.name} workspace is being prepared...`}
              </div>

              <div className="composer-footer">
                <div className="composer-tools">
                  <span className="tool-button">＋</span>
                  <span className="model-indicator">
                    <span className="model-dot" />
                    Local AI · Not connected
                  </span>
                </div>

                <div className="send-button">↑</div>
              </div>
            </div>

            <p className="disclaimer">
              Your workspace. Your models. Your data stays under your control.
            </p>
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

          <div className="context-card">
            <div className="context-icon purple-bg">✳</div>
            <div>
              <strong>No model selected</strong>
              <span>Connect a local model</span>
            </div>
          </div>
        </div>

        <div className="context-block">
          <p className="context-label">PROJECT</p>

          <div className="context-card">
            <div className="context-icon blue-bg">▱</div>
            <div>
              <strong>No project open</strong>
              <span>Nothing in this workspace yet</span>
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
            <span className="system-value offline">Not connected</span>
          </div>

          <div className="system-row">
            <span>Project access</span>
            <span className="system-value">Not granted</span>
          </div>
        </div>

        <div className="context-bottom">
          <div className="tip-icon">✦</div>
          <strong>Getting started</strong>
          <p>
            {activeWorkspace === "general-ai"
              ? "Connect a local AI model and open a project to unlock the full NEXUS development experience."
              : `${currentWorkspace.description} This workspace foundation is ready for future development.`}
          </p>
        </div>
      </aside>
    </main>
  );
}

export default App;
