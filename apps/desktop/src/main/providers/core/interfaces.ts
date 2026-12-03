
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
    onActivity?: (activity: { type: "thinking"; detail?: string }) => void,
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
