
import type { AIProvider } from "./interfaces";

export class ProviderRegistry {
  private readonly providers = new Map<string, AIProvider>();

  register(provider: AIProvider): void {
    const providerId = provider.id.trim();

    if (!providerId) {
      throw new Error("Provider ID cannot be empty.");
    }

    if (this.providers.has(providerId)) {
      throw new Error(`Provider "${providerId}" is already registered.`);
    }

    this.providers.set(providerId, provider);
  }

  get(providerId: string): AIProvider | undefined {
    return this.providers.get(providerId);
  }

  has(providerId: string): boolean {
    return this.providers.has(providerId);
  }

  getAll(): AIProvider[] {
    return Array.from(this.providers.values());
  }

  getAllIds(): string[] {
    return Array.from(this.providers.keys());
  }

  unregister(providerId: string): boolean {
    return this.providers.delete(providerId);
  }

  get size(): number {
    return this.providers.size;
  }

  clear(): void {
    this.providers.clear();
  }
}
