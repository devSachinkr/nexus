
export type ProviderId = string;

export type ModelId = string;

export interface ModelReference {
  providerId: ProviderId;
  modelId: ModelId;
}

export type ChatMessageRole = "system" | "user" | "assistant";

/**
 * A normalized image attachment for multimodal provider requests.
 *
 * `data` contains the raw base64 payload only (without a data-URL prefix).
 * The provider adapter converts it into the wire format required by the
 * selected local runtime or cloud API.
 */
export interface ProviderImageAttachment {
  type: "image";
  mimeType: "image/jpeg" | "image/png" | "image/webp" | "image/gif";
  data: string;
  fileName?: string;
  altText?: string;
}

/**
 * Provider-independent chat message contract.
 *
 * `content` remains a string for backward compatibility with existing
 * text-only providers and persisted conversations. Images are represented
 * separately so adapters can translate them into provider-specific payloads.
 */
export interface ProviderChatMessage {
  role: ChatMessageRole;
  content: string;
  attachments?: ProviderImageAttachment[];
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
 * Model lifecycle capabilities describe which model
 * management operations a provider supports.
 */
export interface ModelLifecycleCapabilities {
  pull: CapabilitySupport;
  cancelPull: CapabilitySupport;
  delete: CapabilitySupport;
}

/**
 * Request to download or pull a model.
 */
export interface ModelPullRequest {
  operationId: string;
  model: ModelReference;
}
/**
 * Generic download lifecycle states.
 */
export type ModelPullStatus =
  | "starting"
  | "downloading"
  | "verifying"
  | "completed"
  | "failed"
  | "cancelled";

/**
 * Normalized download progress.
 *
 * Byte counts are optional because not every provider
 * reports reliable download size information.
 */
export interface ModelPullProgress {
  operationId: string;
  model: ModelReference;

  status: ModelPullStatus;

  completedBytes?: number;
  totalBytes?: number;

  statusMessage?: string;
  error?: string;
}

/**
 * Request to cancel an active model download.
 */
export interface ModelPullCancellationRequest {
  operationId: string;
  model: ModelReference;
}

/**
 * Request to delete an installed model.
 */
export interface ModelDeleteRequest {
  model: ModelReference;
}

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

  /**
   * Human-readable parameter count reported by the provider
   * (for example, "3.2B"). Keep the raw label as well as the
   * numeric count when the provider supplies both.
   */
  parameterSize?: string;
  parameterCount?: number;

  /**
   * Provider-reported quantization and model file type.
   * These values must not be inferred when absent.
   */
  quantization?: string;
  fileType?: number;

  contextLength?: number;
  layerCount?: number;
  attentionHeads?: number;
  keyValueHeads?: number;
  embeddingLength?: number;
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
