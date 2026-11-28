
export {};

declare global {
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

  interface Window {
    nexus: {
      getAppVersion: () => Promise<string>;

      ollama: {
        checkConnection: () => Promise<OllamaConnectionResult>;
        getModels: () => Promise<OllamaModelsResult>;
      };
    };
  }
}
