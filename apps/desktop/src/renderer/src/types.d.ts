
export {};

declare global {
  type WorkspaceId =
    | "general-ai"
    | "app-builder"
    | "design-studio"
    | "presentations";

  type CapabilitySupport =
    | "supported"
    | "unsupported"
    | "unknown";

  type ModelCapability =
    | "text"
    | "vision"
    | "toolCalling"
    | "structuredOutput"
    | "streaming";

  interface ModelCapabilitySet {
    text?: CapabilitySupport;
    vision?: CapabilitySupport;
    toolCalling?: CapabilitySupport;
    structuredOutput?: CapabilitySupport;
    streaming?: CapabilitySupport;
  }

  interface ModelReference {
    providerId: string;
    modelId: string;
  }

  interface ModelLifecycleCapabilities {
    pull: CapabilitySupport;
    cancelPull: CapabilitySupport;
    delete: CapabilitySupport;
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

  type ModelPullStatus =
    | "starting"
    | "downloading"
    | "verifying"
    | "completed"
    | "failed"
    | "cancelled";

  interface ModelPullProgress {
    operationId: string;
    model: ModelReference;
    status: ModelPullStatus;
    completedBytes?: number;
    totalBytes?: number;
    statusMessage?: string;
    error?: string;
  }

  interface AIModel {
    providerId: string;
    modelId: string;
    displayName: string;
    capabilities: ModelCapabilitySet;
    metadata?: {
      sizeBytes?: number;
      digest?: string;
      modifiedAt?: string;
      family?: string;
      parameterSize?: string;
      quantization?: string;
    };
  }

  type ProviderConnectionStatus =
    | "connected"
    | "disconnected"
    | "error"
    | "unknown";

  interface ProviderHealth {
    providerId: string;
    status: ProviderConnectionStatus;
    checkedAt: number;
    version?: string;
    latencyMs?: number;
    error?: string;
  }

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
    providerId?: string;
    model?: string;
  }

  interface CreateChatMessageInput {
    sessionId: string;
    role: "user" | "assistant";
    content: string;
    providerId?: string;
    model?: string;
  }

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


  interface HardwareCpuInfo {
    model: string;
    architecture: string;
    logicalCores: number;
    physicalCores: number | null;
    currentSpeedMHz: number;
  }

  interface HardwareMemoryInfo {
    totalBytes: number;
    availableBytes: number;
    usedBytes: number;
    usagePercent: number;
  }

  interface HardwareGpuInfo {
    name: string;
    vendor: string | null;
    vramTotalBytes: number | null;
    vramFreeBytes: number | null;
    driverVersion: string | null;
    utilizationPercent: number | null;
    detectionSource: "nvidia-smi" | "windows-wmi";
  }

  interface HardwareSystemInfo {
    platform: NodeJS.Platform;
    platformRelease: string;
    operatingSystem: string;
    systemArchitecture: string;
    cpu: HardwareCpuInfo;
    memory: HardwareMemoryInfo;
    gpus: HardwareGpuInfo[];
    detectedAt: string;
    warnings: string[];
  }

  interface Window {
    nexus: {
      hardware: {
        detect: () => Promise<HardwareSystemInfo>;
      };

      getAppVersion: () => Promise<string>;

      providers: {
        list: () => Promise<string[]>;

        checkHealth: (
          providerId: string,
        ) => Promise<ProviderHealth>;

        getModels: (
          providerId: string,
        ) => Promise<AIModel[]>;

        getLifecycleCapabilities: (
          providerId: string,
        ) => Promise<ModelLifecycleCapabilities>;

        pullModel: (
          request: ModelPullRequest,
        ) => Promise<{ success: boolean }>;

        cancelPull: (
          request: ModelPullCancellationRequest,
        ) => Promise<{ success: boolean }>;

        deleteModel: (
          request: ModelDeleteRequest,
        ) => Promise<{ success: boolean }>;

        onPullProgress: (
          callback: (progress: ModelPullProgress) => void,
        ) => () => void;
      };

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
