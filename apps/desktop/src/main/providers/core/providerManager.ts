
import type { AIProvider } from "./interfaces";
import { ProviderRegistry } from "./providerRegistry";

import type {
  AIModel,
  ChatCompletionRequest,
  ProviderConfiguration,
  ProviderHealth,
} from "./types";

export type ModelDiscoveryListener = (
  providerId: string,
  models: AIModel[],
) => void;

export class ProviderManager {
  private readonly registry: ProviderRegistry;
  private readonly initializedProviders = new Set<string>();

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

  async streamChat(
    request: ChatCompletionRequest,
    signal: AbortSignal,
    onToken: (token: string) => void,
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

    await provider.streamChat(request, signal, onToken);
  }

  async disposeProvider(providerId: string): Promise<void> {
    const provider = this.registry.get(providerId);

    if (!provider) {
      return;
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
