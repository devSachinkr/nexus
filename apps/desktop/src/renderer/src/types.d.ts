
export {};

declare global {
  type WorkspaceId =
    | "general-ai"
    | "app-builder"
    | "design-studio"
    | "presentations";

  interface OllamaModel {
    name: string;
    model: string;
    size: number;
    modified_at: string;
    digest: string;
  }

  interface OllamaConnectionResult {
    connected: boolean;
    version?: string;
    error?: string;
  }

  interface OllamaModelsResult {
    success: boolean;
    models: OllamaModel[];
    error?: string;
  }

  interface ChatMessage {
    id: string;
    sessionId: string;
    role: "user" | "assistant";
    content: string;
    createdAt: number;
    model?: string;
  }

  interface CreateChatMessageInput {
    sessionId: string;
    role: "user" | "assistant";
    content: string;
    model?: string;
  }

  interface ChatStreamRequest {
    requestId: string;
    model: string;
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

  interface Window {
    nexus: {
      getAppVersion: () => Promise<string>;

      ollama: {
        checkConnection: () => Promise<OllamaConnectionResult>;
        getModels: () => Promise<OllamaModelsResult>;
      };

      chat: {
        saveMessage: (
          input: CreateChatMessageInput,
        ) => Promise<ChatMessage>;

        getMessages: (
          sessionId: string,
        ) => Promise<ChatMessage[]>;

        deleteMessages: (
          sessionId: string,
        ) => Promise<number>;

        startStream: (
          request: ChatStreamRequest,
        ) => Promise<{ success: boolean }>;

        stopStream: (
          requestId: string,
        ) => Promise<{ success: boolean }>;

        onStreamToken: (
          callback: (event: StreamTokenEvent) => void,
        ) => () => void;

        onStreamComplete: (
          callback: (event: StreamCompleteEvent) => void,
        ) => () => void;

        onStreamError: (
          callback: (event: StreamErrorEvent) => void,
        ) => () => void;
      };
    };
  }
}
