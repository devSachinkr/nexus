
import {
  app,
  BrowserWindow,
  ipcMain,
  Menu,
  dialog,
  type IpcMainInvokeEvent,
} from "electron";

import { join } from "node:path";

import {
  initializeDatabase,
  closeDatabase,
} from "./database/database";

import {
  checkOllamaConnection,
  getOllamaModels,
} from "./services/ollama";

import {
  saveMessage,
  getMessagesBySession,
  deleteMessagesBySession,
  type CreateChatMessageInput,
} from "./services/chat/chatRepository";

import {
  startChatStream,
  stopChatStream,
  stopAllChatStreams,
} from "./services/chat/chatStreamManager";

import type { WorkspaceId } from "./services/ai/prompts/types";

interface ChatStreamRequest {
  requestId: string;
  model: string;
  messages: {
    role: "user" | "assistant";
    content: string;
  }[];
  workspaceId?: WorkspaceId;
}

const VALID_WORKSPACES: WorkspaceId[] = [
  "general-ai",
  "app-builder",
  "design-studio",
  "presentations",
];

let mainWindow: BrowserWindow | null = null;

// Validate that IPC requests originate from the trusted main window.
function validateRenderer(event: IpcMainInvokeEvent): void {
  if (
    !mainWindow ||
    event.sender !== mainWindow.webContents ||
    event.senderFrame !== event.sender.mainFrame
  ) {
    throw new Error("Unauthorized IPC request.");
  }
}

// Runtime validation for untrusted IPC payloads.
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isWorkspaceId(value: unknown): value is WorkspaceId {
  return (
    typeof value === "string" &&
    VALID_WORKSPACES.includes(value as WorkspaceId)
  );
}

function isChatMessageInput(
  input: unknown,
): input is CreateChatMessageInput {
  return (
    isRecord(input) &&
    typeof input.sessionId === "string" &&
    input.sessionId.trim().length > 0 &&
    input.sessionId.length <= 256 &&
    (input.role === "user" || input.role === "assistant") &&
    typeof input.content === "string" &&
    input.content.length > 0 &&
    input.content.length <= 1_000_000 &&
    (input.model === undefined ||
      (typeof input.model === "string" && input.model.length <= 256))
  );
}

function isChatStreamRequest(
  request: unknown,
): request is ChatStreamRequest {
  if (!isRecord(request)) {
    return false;
  }

  if (
    typeof request.requestId !== "string" ||
    request.requestId.trim().length === 0 ||
    request.requestId.length > 128 ||
    typeof request.model !== "string" ||
    request.model.trim().length === 0 ||
    request.model.length > 256 ||
    !Array.isArray(request.messages) ||
    request.messages.length === 0 ||
    request.messages.length > 100
  ) {
    return false;
  }

  // Workspace is optional temporarily for backward compatibility.
  // If supplied, it must be one of the registered workspaces.
  if (
    request.workspaceId !== undefined &&
    !isWorkspaceId(request.workspaceId)
  ) {
    return false;
  }

  // Only user and assistant messages are accepted from Renderer.
  // System prompts are generated exclusively in the Main Process.
  return request.messages.every(
    (message: unknown) =>
      isRecord(message) &&
      (message.role === "user" || message.role === "assistant") &&
      typeof message.content === "string" &&
      message.content.length > 0 &&
      message.content.length <= 1_000_000,
  );
}

// Create the main application window.
function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1000,
    minHeight: 650,
    title: "NEXUS",
    backgroundColor: "#09090b",
    webPreferences: {
      preload: join(__dirname, "../preload/index.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  const windowContents = mainWindow.webContents;

  windowContents.once("destroyed", () => {
    stopAllChatStreams(windowContents);
  });

  if (process.env.ELECTRON_RENDERER_URL) {
    void mainWindow.loadURL(process.env.ELECTRON_RENDERER_URL);
  } else {
    void mainWindow.loadFile(
      join(__dirname, "../renderer/index.html"),
    );
  }

  mainWindow.on("closed", () => {
    mainWindow = null;
  });
}

// Application IPC.
ipcMain.handle("app:get-version", (event) => {
  validateRenderer(event);
  return app.getVersion();
});

// Ollama IPC.
ipcMain.handle("ollama:check-connection", async (event) => {
  validateRenderer(event);
  return await checkOllamaConnection();
});

ipcMain.handle("ollama:get-models", async (event) => {
  validateRenderer(event);
  return await getOllamaModels();
});

// Chat persistence IPC.
ipcMain.handle("chat:save-message", (event, input: unknown) => {
  validateRenderer(event);

  if (!isChatMessageInput(input)) {
    throw new Error("Invalid chat message input.");
  }

  return saveMessage(input);
});

ipcMain.handle("chat:get-messages", (event, sessionId: unknown) => {
  validateRenderer(event);

  if (
    typeof sessionId !== "string" ||
    !sessionId.trim() ||
    sessionId.length > 256
  ) {
    throw new Error("Invalid session ID.");
  }

  return getMessagesBySession(sessionId);
});

ipcMain.handle("chat:delete-messages", (event, sessionId: unknown) => {
  validateRenderer(event);

  if (
    typeof sessionId !== "string" ||
    !sessionId.trim() ||
    sessionId.length > 256
  ) {
    throw new Error("Invalid session ID.");
  }

  return deleteMessagesBySession(sessionId);
});

// Chat streaming IPC.
ipcMain.handle("chat:start-stream", (event, request: unknown) => {
  validateRenderer(event);

  if (!isChatStreamRequest(request)) {
    throw new Error("Invalid chat stream request.");
  }

  startChatStream(event.sender, request);

  return { success: true };
});

ipcMain.handle("chat:stop-stream", (event, requestId: unknown) => {
  validateRenderer(event);

  if (
    typeof requestId !== "string" ||
    !requestId.trim() ||
    requestId.length > 128
  ) {
    throw new Error("Invalid stream request ID.");
  }

  return {
    success: stopChatStream(event.sender, requestId),
  };
});

// Initialize the application.
app.whenReady().then(() => {
  try {
    initializeDatabase();
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Unknown database error";

    dialog.showErrorBox(
      "NEXUS Database Initialization Failed",
      message,
    );

    app.quit();
    return;
  }

  Menu.setApplicationMenu(null);

  createWindow();

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

// Close the database when the application exits.
app.on("before-quit", () => {
  closeDatabase();
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});
