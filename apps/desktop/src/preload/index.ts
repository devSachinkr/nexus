
import { contextBridge, ipcRenderer } from "electron";

type WorkspaceId =
  | "general-ai"
  | "app-builder"
  | "design-studio"
  | "presentations";

interface ChatStreamRequest {
  requestId: string;
  model: string;
  providerId?: string;
  messages: {
    role: "user" | "assistant";
    content: string;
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

const nexusAPI = {
  getAppVersion: (): Promise<string> =>
    ipcRenderer.invoke("app:get-version"),

  providers: {
    list: () =>
      ipcRenderer.invoke("providers:list"),

    checkHealth: (providerId: string) =>
      ipcRenderer.invoke("providers:check-health", providerId),

    getModels: (providerId: string) =>
      ipcRenderer.invoke("providers:get-models", providerId),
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
