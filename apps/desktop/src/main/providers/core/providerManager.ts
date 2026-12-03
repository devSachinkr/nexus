
import type { AIProvider } from "./interfaces";
import { ProviderRegistry } from "./providerRegistry";

import type {
  AIModel,
  ChatCompletionRequest,
  ModelDeleteRequest,
  ModelLifecycleCapabilities,
  ModelPullCancellationRequest,
  ModelPullProgress,
  ModelPullRequest,
  ProviderConfiguration,
  ProviderHealth,
} from "./types";

export type ModelDiscoveryListener = (
  providerId: string,
  models: AIModel[],
) => void;

interface ActiveModelPull {
  providerId: string;
  modelId: string;
  controller: AbortController;
}

export class ProviderManager {
  private readonly registry: ProviderRegistry;
  private readonly initializedProviders = new Set<string>();

  private readonly activeModelPulls = new Map<
    string,
    ActiveModelPull
  >();

  private modelDiscoveryListener?: ModelDiscoveryListener;

  constructor(registry: ProviderRegistry = new ProviderRegistry()) {
    this.registry = registry;
  }

  setModelDiscoveryListener(
    listener: ModelDiscoveryListener,
  ): void {
    this.modelDiscoveryListener = listener;
  }

  register(provider: AIProvider): void {
    this.registry.register(provider);
  }

  getProvider(providerId: string): AIProvider | undefined {
    return this.registry.get(providerId);
  }

  getAllProviders(): AIProvider[] {
    return this.registry.getAll();
  }

  getProviderIds(): string[] {
    return this.registry.getAllIds();
  }

  hasProvider(providerId: string): boolean {
    return this.registry.has(providerId);
  }

  async initializeProvider(
    providerId: string,
    configuration: ProviderConfiguration,
  ): Promise<void> {
    const provider = this.registry.get(providerId);

    if (!provider) {
      throw new Error(`Provider "${providerId}" is not registered.`);
    }

    if (configuration.providerId !== providerId) {
      throw new Error("Provider configuration ID mismatch.");
    }

    if (!configuration.enabled) {
      throw new Error(`Provider "${providerId}" is disabled.`);
    }

    if (this.initializedProviders.has(providerId)) {
      return;
    }

    await provider.initialize(configuration);
    this.initializedProviders.add(providerId);
  }

  async checkProviderHealth(
    providerId: string,
  ): Promise<ProviderHealth> {
    const provider = this.registry.get(providerId);

    if (!provider) {
      throw new Error(`Provider "${providerId}" is not registered.`);
    }

    if (!this.initializedProviders.has(providerId)) {
      throw new Error(`Provider "${providerId}" is not initialized.`);
    }

    return provider.checkHealth();
  }

  async getProviderModels(providerId: string): Promise<AIModel[]> {
    const provider = this.registry.get(providerId);

    if (!provider) {
      throw new Error(`Provider "${providerId}" is not registered.`);
    }

    if (!this.initializedProviders.has(providerId)) {
      throw new Error(`Provider "${providerId}" is not initialized.`);
    }

    if (provider.features.modelDiscovery === "unsupported") {
      throw new Error(
        `Provider "${providerId}" does not support model discovery.`,
      );
    }

    const models = await provider.listModels();

    this.modelDiscoveryListener?.(providerId, models);

    return models;
  }

  getModelLifecycleCapabilities(
    providerId: string,
  ): ModelLifecycleCapabilities {
    const provider = this.registry.get(providerId);

    if (!provider) {
      throw new Error(`Provider "${providerId}" is not registered.`);
    }

    if (!this.initializedProviders.has(providerId)) {
      throw new Error(`Provider "${providerId}" is not initialized.`);
    }

    return (
      provider.getModelLifecycleCapabilities?.() ?? {
        pull: "unknown",
        cancelPull: "unknown",
        delete: "unknown",
      }
    );
  }

  async pullModel(
    request: ModelPullRequest,
    onProgress: (progress: ModelPullProgress) => void,
  ): Promise<void> {
    const { providerId, modelId } = request.model;
    const { operationId } = request;

    if (!operationId.trim() || operationId.length > 128) {
      throw new Error("Invalid model download operation ID.");
    }

    if (!modelId.trim() || modelId.length > 256) {
      throw new Error("Invalid model ID.");
    }

    const provider = this.registry.get(providerId);

    if (!provider) {
      throw new Error(`Provider "${providerId}" is not registered.`);
    }

    if (!this.initializedProviders.has(providerId)) {
      throw new Error(`Provider "${providerId}" is not initialized.`);
    }

    const capabilities = this.getModelLifecycleCapabilities(providerId);

    if (capabilities.pull !== "supported" || !provider.pullModel) {
      throw new Error(
        `Provider "${providerId}" does not support model downloads.`,
      );
    }

    if (this.activeModelPulls.has(operationId)) {
      throw new Error(
        `Download operation "${operationId}" already exists.`,
      );
    }

    const controller = new AbortController();

    this.activeModelPulls.set(operationId, {
      providerId,
      modelId,
      controller,
    });

    const emitProgress = (progress: ModelPullProgress): void => {
      onProgress({
        ...progress,
        operationId,
        model: request.model,
      });
    };

    try {
      await provider.pullModel(
        request,
        controller.signal,
        emitProgress,
      );
    } catch (error) {
      if (controller.signal.aborted) {
        emitProgress({
          operationId,
          model: request.model,
          status: "cancelled",
          statusMessage: "Model download cancelled.",
        });

        return;
      }

      const message =
        error instanceof Error
          ? error.message
          : "Model download failed.";

      emitProgress({
        operationId,
        model: request.model,
        status: "failed",
        statusMessage: "Model download failed.",
        error: message,
      });

      throw error;
    } finally {
      const activeOperation = this.activeModelPulls.get(operationId);

      if (activeOperation?.controller === controller) {
        this.activeModelPulls.delete(operationId);
      }
    }
  }

  cancelPull(
    request: ModelPullCancellationRequest,
  ): boolean {
    const { operationId, model } = request;

    const activeOperation = this.activeModelPulls.get(operationId);

    if (!activeOperation) {
      return false;
    }

    if (
      activeOperation.providerId !== model.providerId ||
      activeOperation.modelId !== model.modelId
    ) {
      throw new Error("Download operation identity mismatch.");
    }

    const capabilities = this.getModelLifecycleCapabilities(
      model.providerId,
    );

    if (capabilities.cancelPull !== "supported") {
      throw new Error(
        `Provider "${model.providerId}" does not support download cancellation.`,
      );
    }

    activeOperation.controller.abort();

    return true;
  }

  async deleteModel(request: ModelDeleteRequest): Promise<void> {
    const { providerId, modelId } = request.model;

    if (!modelId.trim() || modelId.length > 256) {
      throw new Error("Invalid model ID.");
    }

    const provider = this.registry.get(providerId);

    if (!provider) {
      throw new Error(`Provider "${providerId}" is not registered.`);
    }

    if (!this.initializedProviders.has(providerId)) {
      throw new Error(`Provider "${providerId}" is not initialized.`);
    }

    const capabilities = this.getModelLifecycleCapabilities(providerId);

    if (capabilities.delete !== "supported" || !provider.deleteModel) {
      throw new Error(
        `Provider "${providerId}" does not support model deletion.`,
      );
    }

    const isDownloading = Array.from(
      this.activeModelPulls.values(),
    ).some(
      (operation) =>
        operation.providerId === providerId &&
        operation.modelId === modelId,
    );

    if (isDownloading) {
      throw new Error(
        "Cannot delete a model while its download is active.",
      );
    }

    await provider.deleteModel(request);
  }

  async streamChat(
    request: ChatCompletionRequest,
    signal: AbortSignal,
    onToken: (token: string) => void,
    onActivity?: (activity: { type: "thinking"; detail?: string }) => void,
  ): Promise<void> {
    const { providerId } = request.model;

    const provider = this.registry.get(providerId);

    if (!provider) {
      throw new Error(`Provider "${providerId}" is not registered.`);
    }

    if (!this.initializedProviders.has(providerId)) {
      throw new Error(`Provider "${providerId}" is not initialized.`);
    }

    if (signal.aborted) {
      throw new Error("Chat request was cancelled.");
    }

    if (provider.features.streaming === "unsupported") {
      throw new Error(
        `Provider "${providerId}" does not support streaming.`,
      );
    }

    await provider.streamChat(request, signal, onToken, onActivity);
  }

  async disposeProvider(providerId: string): Promise<void> {
    const provider = this.registry.get(providerId);

    if (!provider) {
      return;
    }

    for (const operation of this.activeModelPulls.values()) {
      if (operation.providerId === providerId) {
        operation.controller.abort();
      }
    }

    if (this.initializedProviders.has(providerId)) {
      await provider.dispose();
      this.initializedProviders.delete(providerId);
    }

    this.registry.unregister(providerId);
  }

  async disposeAll(): Promise<void> {
    const providerIds = this.registry.getAllIds();
    const errors: Error[] = [];

    for (const providerId of providerIds) {
      try {
        await this.disposeProvider(providerId);
      } catch (error) {
        errors.push(
          error instanceof Error ? error : new Error(String(error)),
        );
      }
    }

    if (errors.length > 0) {
      throw new AggregateError(
        errors,
        "One or more providers failed to dispose.",
      );
    }
  }
}
