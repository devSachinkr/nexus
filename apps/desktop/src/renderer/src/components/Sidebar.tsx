import type { WorkspaceId } from "../config/workspaces";
import { workspaces } from "../config/workspaces";
import type { Session } from "../sessions/sessionStore";
import { useState } from "react";
interface SidebarProps {
  activeWorkspace: WorkspaceId;
  onWorkspaceChange: (workspaceId: WorkspaceId) => void;
  sessions: Session[];
  activeSessionId: string | null;
  onCreateSession: () => void;
  onSelectSession: (sessionId: string) => void;
  onDeleteSession: (sessionId: string) => void;
  onRenameSession: (sessionId: string, newTitle: string) => void;
  onOpenSettings: () => void;
  onOpenHardware: () => void;
  isHardwareActive: boolean;
}

export default function Sidebar({
  activeWorkspace,
  onWorkspaceChange,
  sessions,
  activeSessionId,
  onCreateSession,
  onOpenSettings,
  onSelectSession,
  onRenameSession,
  onDeleteSession,
  onOpenHardware,
  isHardwareActive,
}: SidebarProps) {
  const workspaceSessions = sessions.filter(
    (session) => session.workspaceId === activeWorkspace,
  );
  const [editingSessionId, setEditingSessionId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState("");
  const startRename = (session: Session) => {
    setEditingSessionId(session.id);
    setEditingTitle(session.title);
  };

  const saveRename = (sessionId: string) => {
    const title = editingTitle.trim();

    if (!title) return;

    onRenameSession(sessionId, title);
    setEditingSessionId(null);
    setEditingTitle("");
  };

  const cancelRename = () => {
    setEditingSessionId(null);
    setEditingTitle("");
  };

  return (
    <aside className="sidebar">
      <div className="brand">
        <div className="brand-logo">N</div>
        <div>
          <h2>NEXUS</h2>
          <span>AI DEVELOPMENT PLATFORM</span>
        </div>
      </div>

      <button className="new-session" type="button" onClick={onCreateSession}>
        <span>＋</span>
        New session
        <span className="shortcut">Ctrl K</span>
      </button>

      <div className="sidebar-scroll-area">
      <div className="sidebar-section">
        <p className="section-label">WORKSPACES</p>

        <nav className="workspace-nav">
          {workspaces.map((workspace) => {
            const isActive = activeWorkspace === workspace.id;

            return (
              <button
                key={workspace.id}
                type="button"
                className={`nav-item ${isActive ? "active" : ""}`}
                onClick={() => onWorkspaceChange(workspace.id)}
                aria-current={isActive ? "page" : undefined}
              >
                <span className="nav-icon">{workspace.icon}</span>
                <span>{workspace.name}</span>

                {isActive && <span className="active-indicator" />}
              </button>
            );
          })}
        </nav>
      </div>

      <div className="sidebar-section">
        <p className="section-label">SYSTEM</p>
        <nav className="workspace-nav">
          <button
            type="button"
            className={`nav-item ${isHardwareActive ? "active" : ""}`}
            onClick={onOpenHardware}
            aria-current={isHardwareActive ? "page" : undefined}
          >
            <span className="nav-icon">▦</span>
            <span>Hardware</span>
            {isHardwareActive && <span className="active-indicator" />}
          </button>
        </nav>
      </div>

      <div className="sidebar-section sessions-section">
        <p className="section-label">SESSION HISTORY</p>

        <div className="session-list">
          {workspaceSessions.length === 0 ? (
            <div className="empty-sessions">
              <p>No conversations yet</p>
              <small>Create a new session to get started</small>
            </div>
          ) : (
            workspaceSessions.map((session) => (
              <div
                key={session.id}
                className={`session-row ${
                  activeSessionId === session.id ? "active" : ""
                }`}
              >
                {editingSessionId === session.id ? (
                  <div className="session-rename-editor">
                    <input
                      autoFocus
                      value={editingTitle}
                      onChange={(event) => setEditingTitle(event.target.value)}
                      onKeyDown={(event) => {
                        if (event.key === "Enter") saveRename(session.id);
                        if (event.key === "Escape") cancelRename();
                      }}
                      aria-label="Session name"
                    />

                    <button
                      type="button"
                      onClick={() => saveRename(session.id)}
                      title="Save"
                    >
                      ✓
                    </button>

                    <button type="button" onClick={cancelRename} title="Cancel">
                      ×
                    </button>
                  </div>
                ) : (
                  <>
                    <button
                      type="button"
                      className="session-item"
                      onClick={() => onSelectSession(session.id)}
                      title={session.title}
                    >
                      <span className="session-item-icon">◷</span>
                      <span className="session-item-title">
                        {session.title}
                      </span>
                    </button>

                    <div className="session-actions">
                      <button
                        type="button"
                        title="Rename session"
                        onClick={() => startRename(session)}
                      >
                        ✎
                      </button>

                      <button
                        type="button"
                        title="Delete session"
                        onClick={() => onDeleteSession(session.id)}
                      >
                        ×
                      </button>
                    </div>
                  </>
                )}
              </div>
            ))
          )}
        </div>
      </div>

      <div className="sidebar-section projects-section">
        <p className="section-label">PROJECTS</p>

        <div className="empty-projects">
          <span>▱</span>
          <p>No projects opened</p>
          <small>Open a folder to get started</small>
        </div>
      </div>

      </div>

      <div className="sidebar-bottom">
        <button type="button" className="sidebar-link" onClick={onOpenSettings}>
          <span>⚙</span>
          Settings
        </button>

        <div className="profile">
          <div className="profile-avatar">N</div>

          <div className="profile-info">
            <strong>Local Workspace</strong>
            <span>Personal environment</span>
          </div>

          <span className="profile-menu">•••</span>
        </div>
      </div>
    </aside>
  );
}
