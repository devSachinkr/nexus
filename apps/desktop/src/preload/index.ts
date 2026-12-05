
import { contextBridge, ipcRenderer } from "electron";

type WorkspaceId =
  | "general-ai"
  | "app-builder"
  | "design-studio"
  | "presentations";
interface ProviderImageAttachment {
  type: "image";
  mimeType:
    | "image/jpeg"
    | "image/png"
    | "image/webp"
    | "image/gif";
  data: string;
  fileName?: string;
  altText?: string;
}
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

interface StreamTokenEvent {
  requestId: string;
  token: string;
}

interface StreamCompleteEvent {
  requestId: string;
}

interface StreamErrorEvent {
  requestId: string;
  error: string;
  cancelled: boolean;
}
interface ModelReference {
  providerId: string;
  modelId: string;
}

interface ModelPullRequest {
  operationId: string;
  model: ModelReference;
}

interface ModelPullCancellationRequest {
  operationId: string;
  model: ModelReference;
}

interface ModelDeleteRequest {
  model: ModelReference;
}

interface ModelLifecycleCapabilities {
  pull: "supported" | "unsupported" | "unknown";
  cancelPull: "supported" | "unsupported" | "unknown";
  delete: "supported" | "unsupported" | "unknown";
}

interface ModelPullProgress {
  operationId: string;
  model: ModelReference;
  status:
    | "starting"
    | "downloading"
    | "verifying"
    | "completed"
    | "failed"
    | "cancelled";
  completedBytes?: number;
  totalBytes?: number;
  statusMessage?: string;
  error?: string;
}

interface ModelResourceEstimateRequest {
  providerId: string;
  modelId: string;
  metadata?: {
    sizeBytes?: number;
    parameterCount?: number;
    parameterSize?: string;
    quantization?: string;
    contextLength?: number;
    layerCount?: number;
    attentionHeads?: number;
    keyValueHeads?: number;
    embeddingLength?: number;
  };
}

const nexusAPI = {
  hardware: {
    detect: () => ipcRenderer.invoke("hardware:detect"),
    estimateModel: (request: ModelResourceEstimateRequest) =>
      ipcRenderer.invoke("hardware:estimate-model", request),
  },
  getAppVersion: (): Promise<string> =>
    ipcRenderer.invoke("app:get-version"),

   providers: {
  list: () =>
    ipcRenderer.invoke("providers:list"),

  checkHealth: (providerId: string) =>
    ipcRenderer.invoke("providers:check-health", providerId),

  getModels: (providerId: string) =>
    ipcRenderer.invoke("providers:get-models", providerId),

  getLifecycleCapabilities: (providerId: string) =>
    ipcRenderer.invoke(
      "providers:get-lifecycle-capabilities",
      providerId,
    ),

  pullModel: (request: ModelPullRequest) =>
    ipcRenderer.invoke("providers:pull-model", request),

  cancelPull: (request: ModelPullCancellationRequest) =>
    ipcRenderer.invoke("providers:cancel-pull", request),

  deleteModel: (request: ModelDeleteRequest) =>
    ipcRenderer.invoke("providers:delete-model", request),

  onPullProgress: (
    callback: (progress: ModelPullProgress) => void,
  ): (() => void) => {
    const listener = (
      _event: Electron.IpcRendererEvent,
      payload: ModelPullProgress,
    ) => callback(payload);

    ipcRenderer.on("providers:pull-progress", listener);

    return () => {
      ipcRenderer.removeListener("providers:pull-progress", listener);
    };
  },
},
  ollama: {
    checkConnection: () =>
      ipcRenderer.invoke("ollama:check-connection"),

    getModels: () =>
      ipcRenderer.invoke("ollama:get-models"),
  },

  chat: {
    saveMessage: (input: {
      sessionId: string;
      role: "user" | "assistant";
      content: string;
      model?: string;
      providerId?: string;
    }) => ipcRenderer.invoke("chat:save-message", input),

    getMessages: (sessionId: string) =>
      ipcRenderer.invoke("chat:get-messages", sessionId),

    deleteMessages: (sessionId: string) =>
      ipcRenderer.invoke("chat:delete-messages", sessionId),

    startStream: (request: ChatStreamRequest) =>
      ipcRenderer.invoke("chat:start-stream", request),

    stopStream: (requestId: string) =>
      ipcRenderer.invoke("chat:stop-stream", requestId),

    onStreamToken: (
      callback: (event: StreamTokenEvent) => void,
    ): (() => void) => {
      const listener = (
        _event: Electron.IpcRendererEvent,
        payload: StreamTokenEvent,
      ) => callback(payload);

      ipcRenderer.on("chat:stream-token", listener);

      return () => {
        ipcRenderer.removeListener("chat:stream-token", listener);
      };
    },

    onStreamActivity: (
      callback: (event: StreamActivityEvent) => void,
    ): (() => void) => {
      const listener = (
        _event: Electron.IpcRendererEvent,
        payload: StreamActivityEvent,
      ) => callback(payload);

      ipcRenderer.on("chat:stream-activity", listener);

      return () => {
        ipcRenderer.removeListener("chat:stream-activity", listener);
      };
    },

    onStreamComplete: (
      callback: (event: StreamCompleteEvent) => void,
    ): (() => void) => {
      const listener = (
        _event: Electron.IpcRendererEvent,
        payload: StreamCompleteEvent,
      ) => callback(payload);

      ipcRenderer.on("chat:stream-complete", listener);

      return () => {
        ipcRenderer.removeListener("chat:stream-complete", listener);
      };
    },

    onStreamError: (
      callback: (event: StreamErrorEvent) => void,
    ): (() => void) => {
      const listener = (
        _event: Electron.IpcRendererEvent,
        payload: StreamErrorEvent,
      ) => callback(payload);

      ipcRenderer.on("chat:stream-error", listener);

      return () => {
        ipcRenderer.removeListener("chat:stream-error", listener);
      };
    },
  },
};

contextBridge.exposeInMainWorld("nexus", nexusAPI);
