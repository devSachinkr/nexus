
export type ProviderId = string;

export type ModelId = string;

export interface ModelReference {
  providerId: ProviderId;
  modelId: ModelId;
}

export type ChatMessageRole = "system" | "user" | "assistant";

export interface ProviderChatMessage {
  role: ChatMessageRole;
  content: string;
}

export interface ChatGenerationOptions {
  temperature?: number;
  topP?: number;
  maxTokens?: number;
  stopSequences?: string[];
  seed?: number;
}

export interface ChatCompletionRequest {
  model: ModelReference;
  messages: ProviderChatMessage[];
  options?: ChatGenerationOptions;
}

export type CapabilitySupport =
  | "supported"
  | "unsupported"
  | "unknown";

export type ModelCapability =
  | "text"
  | "vision"
  | "toolCalling"
  | "structuredOutput"
  | "streaming";

export type ModelCapabilitySet = Partial<
  Record<ModelCapability, CapabilitySupport>
>;

/**
 * Provider-level features describe the adapter/runtime,
 * not an individual model.
 */
export type ProviderFeature =
  | "modelDiscovery"
  | "streaming"
  | "cancellation"
  | "healthCheck";

export type ProviderFeatureSet = Partial<
  Record<ProviderFeature, CapabilitySupport>
>;

/**
 * Normalized metadata shared across different AI providers.
 * Only populate fields when the provider supplies reliable data.
 */
export interface ModelMetadata {
  sizeBytes?: number;
  digest?: string;
  modifiedAt?: string;

  family?: string;
  families?: string[];
  architecture?: string;
  format?: string;

  parameterSize?: string;
  quantization?: string;

  contextLength?: number;
}

/**
 * Unified model representation.
 */
export interface AIModel {
  providerId: ProviderId;
  modelId: ModelId;
  displayName: string;

  capabilities: ModelCapabilitySet;

  metadata?: ModelMetadata;
}

/**
 * Provider health information.
 */
export type ProviderConnectionStatus =
  | "connected"
  | "disconnected"
  | "error"
  | "unknown";

export interface ProviderHealth {
  providerId: ProviderId;
  status: ProviderConnectionStatus;

  checkedAt: number;

  version?: string;
  latencyMs?: number;
  error?: string;
}

export interface ProviderConfiguration {
  providerId: ProviderId;
  enabled: boolean;

  baseUrl?: string;
  requestTimeoutMs?: number;

  settings?: Record<string, unknown>;
}
