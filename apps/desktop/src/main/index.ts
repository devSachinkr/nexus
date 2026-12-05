import {
  app,
  BrowserWindow,
  ipcMain,
  Menu,
  dialog,
  type IpcMainInvokeEvent,
} from "electron";

import type {
  ModelDeleteRequest,
  ModelPullCancellationRequest,
  ModelPullRequest,
  ModelReference,
  ProviderImageAttachment,
} from "./providers/core/types";
import {
  registerProviderCapabilities,
  getModelCapabilities,
} from "./services/ai/capabilities/modelCapabilities";
import { join } from "node:path";

import { initializeDatabase, closeDatabase } from "./database/database";

import { checkOllamaConnection, getOllamaModels } from "./services/ollama";
import { detectHardware } from "./services/hardware/hardwareDetection";
import {
  estimateModelResources,
  type ResourceModelInput,
} from "./services/hardware/resourceEstimator";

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

import { ProviderRegistry } from "./providers/core/providerRegistry";
import { ProviderManager } from "./providers/core/providerManager";
import { OllamaProvider } from "./providers/adapters/ollama/ollamaProvider";

import type { WorkspaceId } from "./services/ai/prompts/types";

interface ChatStreamRequest {
  requestId: string;
  model: string;
  providerId?: string;

  messages: {
    role: "user" | "assistant";
    content: string;
    attachments?: ProviderImageAttachment[];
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

const providerRegistry = new ProviderRegistry();
const providerManager = new ProviderManager(providerRegistry);

providerManager.setModelDiscoveryListener((providerId, models) => {
  for (const model of models) {
    if (model.providerId !== providerId) {
      continue;
    }

    const reference = {
      providerId,
      modelId: model.modelId,
    };

    registerProviderCapabilities(reference, model.capabilities, false);

    const registered = getModelCapabilities(reference);

    console.log("[NEXUS] Retrieved capabilities:", registered);

    const unknownProvider = getModelCapabilities({
      providerId: "unknown-provider",
      modelId: model.modelId,
    });

    console.log("[NEXUS] Unknown provider defaults:", unknownProvider);

    const isolatedCopy = getModelCapabilities(reference);
    isolatedCopy.vision = true;

    const afterMutation = getModelCapabilities(reference);

    console.log(
      "[NEXUS] Registry mutation protection:",
      afterMutation.vision === registered.vision,
    );
    console.log("[NEXUS] Capability registration:", reference);
  }
});
function validateRenderer(event: IpcMainInvokeEvent): void {
  if (
    !mainWindow ||
    event.sender !== mainWindow.webContents ||
    event.senderFrame !== event.sender.mainFrame
  ) {
    throw new Error("Unauthorized IPC request.");
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function isModelReference(input: unknown): input is ModelReference {
  return (
    isRecord(input) &&
    typeof input.providerId === "string" &&
    input.providerId.trim().length > 0 &&
    input.providerId.length <= 128 &&
    typeof input.modelId === "string" &&
    input.modelId.trim().length > 0 &&
    input.modelId.length <= 256
  );
}

function isModelPullRequest(input: unknown): input is ModelPullRequest {
  return (
    isRecord(input) &&
    typeof input.operationId === "string" &&
    input.operationId.trim().length > 0 &&
    input.operationId.length <= 128 &&
    isModelReference(input.model)
  );
}

function isModelPullCancellationRequest(
  input: unknown,
): input is ModelPullCancellationRequest {
  return (
    isRecord(input) &&
    typeof input.operationId === "string" &&
    input.operationId.trim().length > 0 &&
    input.operationId.length <= 128 &&
    isModelReference(input.model)
  );
}

function isModelDeleteRequest(input: unknown): input is ModelDeleteRequest {
  return isRecord(input) && isModelReference(input.model);
}
function isWorkspaceId(value: unknown): value is WorkspaceId {
  return (
    typeof value === "string" && VALID_WORKSPACES.includes(value as WorkspaceId)
  );
}

function isChatMessageInput(input: unknown): input is CreateChatMessageInput {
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
      (typeof input.model === "string" && input.model.length <= 256)) &&
    (input.providerId === undefined ||
      (typeof input.providerId === "string" &&
        input.providerId.trim().length > 0 &&
        input.providerId.length <= 128))
  );
}
const MAX_IMAGE_COUNT = 4;
const MAX_IMAGE_SIZE = 10 * 1024 * 1024;
const MAX_TOTAL_IMAGE_SIZE = 20 * 1024 * 1024;

const ALLOWED_IMAGE_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
] as const;

function isProviderImageAttachment(
  input: unknown,
): input is ProviderImageAttachment {
  if (!isRecord(input)) {
    return false;
  }

  if (
    input.type !== "image" ||
    typeof input.mimeType !== "string" ||
    !ALLOWED_IMAGE_TYPES.includes(
      input.mimeType as (typeof ALLOWED_IMAGE_TYPES)[number],
    ) ||
    typeof input.data !== "string" ||
    input.data.length === 0
  ) {
    return false;
  }

  if (
    input.fileName !== undefined &&
    (typeof input.fileName !== "string" || input.fileName.length > 255)
  ) {
    return false;
  }

  if (
    input.altText !== undefined &&
    (typeof input.altText !== "string" || input.altText.length > 1000)
  ) {
    return false;
  }

  // Reject malformed Base64.
  if (
    input.data.length % 4 !== 0 ||
    !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(
      input.data,
    )
  ) {
    return false;
  }

  const buffer = Buffer.from(input.data, "base64");

  if (
    buffer.length === 0 ||
    buffer.length > MAX_IMAGE_SIZE ||
    buffer.toString("base64") !== input.data
  ) {
    return false;
  }

  // Verify the actual image file signature.
  switch (input.mimeType) {
    case "image/jpeg":
      return (
        buffer.length >= 3 &&
        buffer[0] === 0xff &&
        buffer[1] === 0xd8 &&
        buffer[2] === 0xff
      );

    case "image/png":
      return (
        buffer.length >= 8 &&
        buffer
          .subarray(0, 8)
          .equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
      );

    case "image/webp":
      return (
        buffer.length >= 12 &&
        buffer.toString("ascii", 0, 4) === "RIFF" &&
        buffer.toString("ascii", 8, 12) === "WEBP"
      );

    case "image/gif":
      return (
        buffer.length >= 6 &&
        ["GIF87a", "GIF89a"].includes(buffer.toString("ascii", 0, 6))
      );

    default:
      return false;
  }
}
function isChatStreamRequest(request: unknown): request is ChatStreamRequest {
  if (!isRecord(request)) {
    return false;
  }

  if (
    request.providerId !== undefined &&
    (typeof request.providerId !== "string" ||
      request.providerId.trim().length === 0 ||
      request.providerId.length > 128)
  ) {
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

  if (
    request.workspaceId !== undefined &&
    !isWorkspaceId(request.workspaceId)
  ) {
    return false;
  }

  let totalImageSize = 0;

  for (const message of request.messages) {
    if (
      !isRecord(message) ||
      (message.role !== "user" && message.role !== "assistant") ||
      typeof message.content !== "string" ||
      message.content.length > 1_000_000 ||
      (message.attachments !== undefined && !Array.isArray(message.attachments))
    ) {
      return false;
    }

    const attachments: unknown[] = Array.isArray(message.attachments)
      ? message.attachments
      : [];

    if (attachments.length > MAX_IMAGE_COUNT) {
      return false;
    }

    // Only user messages may contain image attachments.
    if (message.role === "assistant" && attachments.length > 0) {
      return false;
    }

    for (const attachment of attachments) {
      if (!isProviderImageAttachment(attachment)) {
        return false;
      }

      const imageBuffer = Buffer.from(attachment.data, "base64");

      totalImageSize += imageBuffer.length;

      if (totalImageSize > MAX_TOTAL_IMAGE_SIZE) {
        return false;
      }
    }

    // An empty text message is valid only when it contains images.
    if (message.content.trim().length === 0 && attachments.length === 0) {
      return false;
    }
  }

  return true;
}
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
    void mainWindow.loadFile(join(__dirname, "../renderer/index.html"));
  }
  // Open DevTools automatically in development mode only.
  if (process.env.ELECTRON_RENDERER_URL) {
    windowContents.openDevTools({
      mode: "detach",
    });
  }

  mainWindow.on("closed", () => {
    mainWindow = null;
  });
}

ipcMain.handle("app:get-version", (event) => {
  validateRenderer(event);
  return app.getVersion();
});

// Hardware detection IPC. System inspection stays in the Electron main process.
ipcMain.handle("hardware:detect", async (event) => {
  validateRenderer(event);
  return detectHardware();
});

// Model preflight estimation. Renderer input is treated as untrusted metadata.
ipcMain.handle("hardware:estimate-model", async (event, request: unknown) => {
  validateRenderer(event);

  if (
    typeof request !== "object" ||
    request === null ||
    Array.isArray(request)
  ) {
    throw new Error("Invalid model resource estimate request.");
  }

  const candidate = request as Record<string, unknown>;
  const providerId = candidate.providerId;
  const modelId = candidate.modelId;
  const metadata = candidate.metadata;

  if (
    typeof providerId !== "string" ||
    !providerId.trim() ||
    providerId.length > 128 ||
    typeof modelId !== "string" ||
    !modelId.trim() ||
    modelId.length > 512 ||
    (metadata !== undefined &&
      (typeof metadata !== "object" ||
        metadata === null ||
        Array.isArray(metadata)))
  ) {
    throw new Error("Invalid model resource estimate request.");
  }

  const allowedNumeric = [
    "sizeBytes",
    "parameterCount",
    "contextLength",
    "layerCount",
    "attentionHeads",
    "keyValueHeads",
    "embeddingLength",
  ];
  const safeMetadata: ResourceModelInput["metadata"] = {};
  if (metadata && typeof metadata === "object") {
    const raw = metadata as Record<string, unknown>;
    for (const key of allowedNumeric) {
      const value = raw[key];
      if (value !== undefined) {
        if (
          typeof value !== "number" ||
          !Number.isFinite(value) ||
          value <= 0
        ) {
          throw new Error(`Invalid model metadata: ${key}.`);
        }
        safeMetadata[key as keyof NonNullable<ResourceModelInput["metadata"]>] =
          value as never;
      }
    }
    for (const key of ["quantization", "parameterSize"] as const) {
      const value = raw[key];
      if (value !== undefined) {
        if (typeof value !== "string" || value.length > 64) {
          throw new Error(`Invalid model metadata: ${key}.`);
        }
        safeMetadata[key] = value;
      }
    }
  }

  const hardware = await detectHardware();
  return estimateModelResources(
    {
      providerId,
      modelId,
      metadata: safeMetadata,
      requestedContextLength: 4096,
    },
    hardware,
  );
});

// Generic provider IPC.
ipcMain.handle("providers:list", (event) => {
  validateRenderer(event);
  return providerManager.getProviderIds();
});

ipcMain.handle("providers:check-health", async (event, providerId: unknown) => {
  validateRenderer(event);

  if (
    typeof providerId !== "string" ||
    !providerId.trim() ||
    providerId.length > 128
  ) {
    throw new Error("Invalid provider ID.");
  }

  return providerManager.checkProviderHealth(providerId);
});

ipcMain.handle("providers:get-models", async (event, providerId: unknown) => {
  validateRenderer(event);

  if (
    typeof providerId !== "string" ||
    !providerId.trim() ||
    providerId.length > 128
  ) {
    throw new Error("Invalid provider ID.");
  }

  return providerManager.getProviderModels(providerId);
});
ipcMain.handle(
  "providers:get-lifecycle-capabilities",
  (event, providerId: unknown) => {
    validateRenderer(event);

    if (
      typeof providerId !== "string" ||
      !providerId.trim() ||
      providerId.length > 128
    ) {
      throw new Error("Invalid provider ID.");
    }

    return providerManager.getModelLifecycleCapabilities(providerId);
  },
);

ipcMain.handle("providers:pull-model", async (event, request: unknown) => {
  validateRenderer(event);

  if (!isModelPullRequest(request)) {
    throw new Error("Invalid model pull request.");
  }

  await providerManager.pullModel(request, (progress) => {
    if (!event.sender.isDestroyed()) {
      event.sender.send("providers:pull-progress", progress);
    }
  });

  return { success: true };
});

ipcMain.handle("providers:cancel-pull", (event, request: unknown) => {
  validateRenderer(event);

  if (!isModelPullCancellationRequest(request)) {
    throw new Error("Invalid model pull cancellation request.");
  }

  return {
    success: providerManager.cancelPull(request),
  };
});

ipcMain.handle("providers:delete-model", async (event, request: unknown) => {
  validateRenderer(event);

  if (!isModelDeleteRequest(request)) {
    throw new Error("Invalid model deletion request.");
  }

  await providerManager.deleteModel(request);

  return { success: true };
});
// Legacy Ollama IPC retained for backward compatibility.
ipcMain.handle("ollama:check-connection", async (event) => {
  validateRenderer(event);
  return checkOllamaConnection();
});

ipcMain.handle("ollama:get-models", async (event) => {
  validateRenderer(event);
  return getOllamaModels();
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

  startChatStream(event.sender, request, providerManager);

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

app.whenReady().then(async () => {
  try {
    initializeDatabase();

    providerManager.register(new OllamaProvider());

    await providerManager.initializeProvider("ollama", {
      providerId: "ollama",
      enabled: true,
      baseUrl: "http://127.0.0.1:11434",
      requestTimeoutMs: 3000,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Unknown initialization error";

    dialog.showErrorBox("NEXUS Initialization Failed", message);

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

app.on("before-quit", () => {
  closeDatabase();
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});
