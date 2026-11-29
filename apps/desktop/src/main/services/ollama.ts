
  const OLLAMA_BASE_URL = "http://127.0.0.1:11434";
  const REQUEST_TIMEOUT_MS = 3000;

  export interface OllamaModel {
    name: string;
    model: string;
    size: number;
    modified_at: string;
    digest: string;
  }

  export interface OllamaTagsResponse {
    models: OllamaModel[];
  }

  export interface OllamaConnectionResult {
    connected: boolean;
    version?: string;
    error?: string;
  }

  export interface OllamaModelsResult {
    success: boolean;
    models: OllamaModel[];
    error?: string;
  }

  async function ollamaRequest<T>(endpoint: string): Promise<T> {
    const response = await fetch(
      `${OLLAMA_BASE_URL}${endpoint}`,
      {
        method: "GET",
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        headers: {
          Accept: "application/json",
        },
      }
    );

    if (!response.ok) {
      throw new Error(`Ollama returned HTTP ${response.status}`);
    }

    return (await response.json()) as T;
  }


  export async function checkOllamaConnection(): Promise<OllamaConnectionResult> {
    try {
      const response = await ollamaRequest<{ models: OllamaModel[] }>("/api/tags");

      if (!Array.isArray(response.models)) {
        throw new Error("Invalid response received from Ollama");
      }

      let version: string | undefined;

      try {
        const versionResponse = await ollamaRequest<{ version: string }>(
          "/api/version",
        );
        version = versionResponse.version;
      } catch {
        // Version detection is optional.
        // A working Ollama connection should remain connected.
      }

      return {
        connected: true,
        version,
      };
    } catch (error) {
      return {
        connected: false,
        error:
          error instanceof Error
            ? error.message
            : "Unable to connect to Ollama",
      };
    }
  }

  export async function getOllamaModels(): Promise<OllamaModelsResult> {
    try {
      const response = await ollamaRequest<OllamaTagsResponse>(
        "/api/tags"
      );

      if (!Array.isArray(response.models)) {
        throw new Error("Invalid model list received from Ollama");
      }

      return {
        success: true,
        models: response.models,
      };
    } catch (error) {
      return {
        success: false,
        models: [],
        error:
          error instanceof Error
            ? error.message
            : "Unable to retrieve Ollama models",
      };
    }
  }
