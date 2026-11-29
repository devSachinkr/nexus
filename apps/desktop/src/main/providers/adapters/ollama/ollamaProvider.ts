
import type { AIProvider } from "../../core/interfaces";

import type {
  AIModel,
  ChatCompletionRequest,
  ProviderConfiguration,
  ProviderFeatureSet,
  ProviderHealth,
} from "../../core/types";

import { OllamaClient } from "./ollamaClient";

export class OllamaProvider implements AIProvider {
  readonly id = "ollama";
  readonly name = "Ollama";

  readonly features: ProviderFeatureSet = {
    modelDiscovery: "supported",
    streaming: "supported",
    cancellation: "supported",
    healthCheck: "supported",
  };

  private readonly client = new OllamaClient();
  private initialized = false;

  async initialize(
    configuration: ProviderConfiguration,
  ): Promise<void> {
    if (configuration.providerId !== this.id) {
      throw new Error("Invalid Ollama provider configuration.");
    }

    this.client.configure(configuration);
    this.initialized = true;
  }

  async checkHealth(): Promise<ProviderHealth> {
    this.ensureInitialized();
    return this.client.checkHealth();
  }

  async listModels(): Promise<AIModel[]> {
    this.ensureInitialized();

    const models = await this.client.listModels();

    return models.map((model) => ({
      providerId: this.id,
      modelId: model.name,
      displayName: model.name,
      capabilities: {
        text: "supported",
        streaming: "supported",
        vision: "unknown",
        toolCalling: "unknown",
        structuredOutput: "unknown",
      },
      metadata: {
        sizeBytes: model.size,
        digest: model.digest,
        modifiedAt: model.modified_at,
      },
    }));
  }

  async streamChat(
    request: ChatCompletionRequest,
    signal: AbortSignal,
    onToken: (token: string) => void,
  ): Promise<void> {
    this.ensureInitialized();

    if (request.model.providerId !== this.id) {
      throw new Error("Chat request provider does not match Ollama.");
    }

    await this.client.streamChat(
      {
        model: request.model.modelId,
        messages: request.messages,
        options: request.options
          ? {
              temperature: request.options.temperature,
              top_p: request.options.topP,
              num_predict: request.options.maxTokens,
              stop: request.options.stopSequences,
              seed: request.options.seed,
            }
          : undefined,
      },
      signal,
      onToken,
    );
  }

  async dispose(): Promise<void> {
    this.initialized = false;
  }

  private ensureInitialized(): void {
    if (!this.initialized) {
      throw new Error("Ollama provider is not initialized.");
    }
  }
}
