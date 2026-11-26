
import type { WorkspaceId } from "../config/workspaces";
import { workspaces } from "../config/workspaces";

interface SidebarProps {
  activeWorkspace: WorkspaceId;
  onWorkspaceChange: (workspaceId: WorkspaceId) => void;
}

export default function Sidebar({
  activeWorkspace,
  onWorkspaceChange,
}: SidebarProps) {
  return (
    <aside className="sidebar">
      <div className="brand">
        <div className="brand-logo">N</div>
        <div>
          <h2>NEXUS</h2>
          <span>AI DEVELOPMENT PLATFORM</span>
        </div>
      </div>

      <button className="new-session" type="button">
        <span>＋</span>
        New session
        <span className="shortcut">Ctrl K</span>
      </button>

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

      <div className="sidebar-section projects-section">
        <p className="section-label">PROJECTS</p>

        <div className="empty-projects">
          <span>▱</span>
          <p>No projects opened</p>
          <small>Open a folder to get started</small>
        </div>
      </div>

      <div className="sidebar-bottom">
        <div className="sidebar-link">
          <span>⚙</span> Settings
        </div>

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
