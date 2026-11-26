
import type { WorkspaceId } from "../config/workspaces";

export interface Session {
  id: string;
  title: string;
  workspaceId: WorkspaceId;
  createdAt: number;
  updatedAt: number;
}

const STORAGE_KEY = "nexus:sessions";

const isValidSession = (value: unknown): value is Session => {
  if (typeof value !== "object" || value === null) {
    return false;
  }

  const session = value as Record<string, unknown>;

  return (
    typeof session.id === "string" &&
    typeof session.title === "string" &&
    typeof session.createdAt === "number" &&
    typeof session.updatedAt === "number" &&
    ["general-ai", "app-builder", "design-studio", "presentations"].includes(
      session.workspaceId as string,
    )
  );
};

export function getSessions(): Session[] {
  try {
    const storedData = localStorage.getItem(STORAGE_KEY);

    if (!storedData) {
      return [];
    }

    const parsedData: unknown = JSON.parse(storedData);

    if (!Array.isArray(parsedData)) {
      return [];
    }

    return parsedData.filter(isValidSession);
  } catch {
    return [];
  }
}

function saveSessions(sessions: Session[]): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(sessions));
}

export function createSession(workspaceId: WorkspaceId): Session {
  const now = Date.now();

  const newSession: Session = {
    id: crypto.randomUUID(),
    title: "New Session",
    workspaceId,
    createdAt: now,
    updatedAt: now,
  };

  const sessions = getSessions();

  saveSessions([newSession, ...sessions]);

  return newSession;
}

export function renameSession(
  sessionId: string,
  newTitle: string,
): Session[] {
  const title = newTitle.trim();

  if (!title) {
    return getSessions();
  }

  const sessions = getSessions().map((session) =>
    session.id === sessionId
      ? { ...session, title, updatedAt: Date.now() }
      : session,
  );

  saveSessions(sessions);

  return sessions;
}

export function deleteSession(sessionId: string): Session[] {
  const sessions = getSessions().filter(
    (session) => session.id !== sessionId,
  );

  saveSessions(sessions);

  return sessions;
}
