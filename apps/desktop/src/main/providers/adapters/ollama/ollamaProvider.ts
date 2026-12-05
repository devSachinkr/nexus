import type { AIProvider } from "../../core/interfaces";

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
} from "../../core/types";

import { OllamaClient } from "./ollamaClient";
import { validateImageAttachments } from "../../../services/vision/imageValidation";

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

  async initialize(configuration: ProviderConfiguration): Promise<void> {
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

    return Promise.all(
      models.map(async (model): Promise<AIModel> => {
        const details = await this.client.getModelDetails(model.name);

        return {
          providerId: this.id,
          modelId: model.name,
          displayName: model.name,
          capabilities: {
            text: "supported",
            streaming: "supported",
            vision:
              details?.capabilities === undefined
                ? "unknown"
                : details.capabilities.includes("vision")
                  ? "supported"
                  : "unsupported",
            toolCalling:
              details?.capabilities === undefined
                ? "unknown"
                : details.capabilities.includes("tools")
                  ? "supported"
                  : "unsupported",
            structuredOutput: "unknown",
          },
          metadata: {
            sizeBytes: model.size,
            digest: model.digest,
            modifiedAt: model.modified_at,
            ...(details?.family ? { family: details.family } : {}),
            ...(details?.families ? { families: details.families } : {}),
            ...(details?.architecture
              ? { architecture: details.architecture }
              : {}),
            ...(details?.format ? { format: details.format } : {}),
            ...(details?.parameterSize
              ? { parameterSize: details.parameterSize }
              : {}),
            ...(details?.parameterCount !== undefined
              ? { parameterCount: details.parameterCount }
              : {}),
            ...(details?.quantization
              ? { quantization: details.quantization }
              : {}),
            ...(details?.fileType !== undefined
              ? { fileType: details.fileType }
              : {}),
            ...(details?.contextLength !== undefined
              ? { contextLength: details.contextLength }
              : {}),
            ...(details?.layerCount !== undefined
              ? { layerCount: details.layerCount }
              : {}),
            ...(details?.attentionHeads !== undefined
              ? { attentionHeads: details.attentionHeads }
              : {}),
            ...(details?.keyValueHeads !== undefined
              ? { keyValueHeads: details.keyValueHeads }
              : {}),
            ...(details?.embeddingLength !== undefined
              ? { embeddingLength: details.embeddingLength }
              : {}),
          },
        };
      }),
    );
  }

  getModelLifecycleCapabilities(): ModelLifecycleCapabilities {
    return {
      pull: "supported",
      cancelPull: "supported",
      delete: "supported",
    };
  }

  async pullModel(
    request: ModelPullRequest,
    signal: AbortSignal,
    onProgress: (progress: ModelPullProgress) => void,
  ): Promise<void> {
    this.ensureInitialized();

    if (request.model.providerId !== this.id) {
      throw new Error("Model provider does not match Ollama.");
    }

    await this.client.pullModel(
      request.model.modelId,
      request.operationId,
      signal,
      onProgress,
    );
  }

  async deleteModel(request: ModelDeleteRequest): Promise<void> {
    this.ensureInitialized();

    if (request.model.providerId !== this.id) {
      throw new Error("Model provider does not match Ollama.");
    }

    await this.client.deleteModel(request.model.modelId);
  }

  async streamChat(
    request: ChatCompletionRequest,
    signal: AbortSignal,
    onToken: (token: string) => void,
    onActivity?: (activity: { type: "thinking"; detail?: string }) => void,
  ): Promise<void> {
    this.ensureInitialized();

    if (request.model.providerId !== this.id) {
      throw new Error("Chat request provider does not match Ollama.");
    }

    const hasImageAttachments = request.messages.some(
      (message) => (message.attachments?.length ?? 0) > 0,
    );

    if (hasImageAttachments) {
      const details = await this.client.getModelDetails(request.model.modelId);

      if (details?.capabilities === undefined) {
        throw new Error(
          `Unable to verify vision capability for Ollama model "${request.model.modelId}". Image requests are blocked because model capabilities are unknown. Refresh model details or select a verified vision model.`,
        );
      }

      if (!details.capabilities.includes("vision")) {
        throw new Error(
          `Ollama model "${request.model.modelId}" does not support vision. Select a vision-capable model to send images.`,
        );
      }
    }

    const messages = request.messages.map((message) => {
      if (message.attachments?.length) {
        if (message.role !== "user") {
          throw new Error("Image attachments are only supported on user messages.");
        }

        validateImageAttachments(message.attachments);
      }

      return {
        role: message.role,
        content: message.content,
        ...(message.attachments?.length
          ? {
              images: message.attachments.map((attachment) => {
                if (attachment.type !== "image") {
                  throw new Error("Unsupported attachment type for Ollama.");
                }

                return attachment.data;
              }),
            }
          : {}),
      };
    });

    await this.client.streamChat(
      {
        model: request.model.modelId,
        messages,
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
      onActivity,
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
