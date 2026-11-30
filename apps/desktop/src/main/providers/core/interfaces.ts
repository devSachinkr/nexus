
import type {
  AIModel,
  ChatCompletionRequest,
  ModelDeleteRequest,
  ModelLifecycleCapabilities,
  ModelPullProgress,
  ModelPullRequest,
  ProviderConfiguration,
  ProviderFeatureSet,
  ProviderHealth,
} from "./types";

/**
 * Every AI provider adapter must implement this contract.
 *
 * Provider-specific API communication must remain
 * inside its respective adapter.
 */
export interface AIProvider {
  readonly id: string;

  readonly name: string;

  readonly features: ProviderFeatureSet;

  initialize(
    configuration: ProviderConfiguration,
  ): Promise<void>;

  checkHealth(): Promise<ProviderHealth>;

  listModels(): Promise<AIModel[]>;

  streamChat(
    request: ChatCompletionRequest,
    signal: AbortSignal,
    onToken: (token: string) => void,
  ): Promise<void>;


  getModelLifecycleCapabilities?():
    ModelLifecycleCapabilities;


  pullModel?(
    request: ModelPullRequest,
    signal: AbortSignal,
    onProgress: (progress: ModelPullProgress) => void,
  ): Promise<void>;

 
  deleteModel?(
    request: ModelDeleteRequest,
  ): Promise<void>;

  dispose(): Promise<void>;
}
