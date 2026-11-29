
import type {
  ProviderConfiguration,
  ProviderHealth,
} from "../../core/types";

export interface OllamaModel {
  name: string;
  model: string;
  size: number;
  modified_at: string;
  digest: string;
}

interface OllamaTagsResponse {
  models: OllamaModel[];
}

interface OllamaVersionResponse {
  version: string;
}

interface OllamaChatChunk {
  message?: {
    role?: string;
    content?: string;
  };
  done?: boolean;
  error?: string;
}

interface OllamaChatOptions {
  temperature?: number;
  top_p?: number;
  num_predict?: number;
  stop?: string[];
  seed?: number;
}

export interface OllamaChatRequest {
  model: string;
  messages: Array<{
    role: "system" | "user" | "assistant";
    content: string;
  }>;
  options?: OllamaChatOptions;
}

export class OllamaClient {
  private baseUrl = "http://127.0.0.1:11434";
  private timeoutMs = 3000;

  configure(configuration: ProviderConfiguration): void {
    if (configuration.baseUrl?.trim()) {
      this.baseUrl = configuration.baseUrl.trim().replace(/\/+$/, "");
    }

    if (configuration.requestTimeoutMs !== undefined) {
      if (
        !Number.isFinite(configuration.requestTimeoutMs) ||
        configuration.requestTimeoutMs <= 0
      ) {
        throw new Error("Invalid Ollama request timeout.");
      }

      this.timeoutMs = configuration.requestTimeoutMs;
    }
  }

  private async request<T>(endpoint: string): Promise<T> {
    const response = await fetch(`${this.baseUrl}${endpoint}`, {
      method: "GET",
      headers: {
        Accept: "application/json",
      },
      signal: AbortSignal.timeout(this.timeoutMs),
    });

    if (!response.ok) {
      throw new Error(`Ollama returned HTTP ${response.status}.`);
    }

    return (await response.json()) as T;
  }

  async checkHealth(): Promise<ProviderHealth> {
    const checkedAt = Date.now();
    const startTime = Date.now();

    try {
      const tags = await this.request<OllamaTagsResponse>("/api/tags");

      if (!Array.isArray(tags.models)) {
        throw new Error("Invalid response received from Ollama.");
      }

      let version: string | undefined;

      try {
        const result = await this.request<OllamaVersionResponse>(
          "/api/version",
        );

        version = result.version;
      } catch {
        // Version detection is optional.
      }

      return {
        providerId: "ollama",
        status: "connected",
        checkedAt,
        latencyMs: Date.now() - startTime,
        version,
      };
    } catch (error) {
      return {
        providerId: "ollama",
        status: "disconnected",
        checkedAt,
        latencyMs: Date.now() - startTime,
        error:
          error instanceof Error
            ? error.message
            : "Unable to connect to Ollama.",
      };
    }
  }

  async listModels(): Promise<OllamaModel[]> {
    const response = await this.request<OllamaTagsResponse>("/api/tags");

    if (!Array.isArray(response.models)) {
      throw new Error("Invalid model list received from Ollama.");
    }

    return response.models;
  }

  async streamChat(
    request: OllamaChatRequest,
    signal: AbortSignal,
    onToken: (token: string) => void,
  ): Promise<void> {
    if (!request.model.trim()) {
      throw new Error("An AI model must be selected.");
    }

    if (request.messages.length === 0) {
      throw new Error("At least one message is required.");
    }

    const response = await fetch(`${this.baseUrl}/api/chat`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/x-ndjson",
      },
      body: JSON.stringify({
        model: request.model,
        messages: request.messages,
        stream: true,
        ...(request.options ? { options: request.options } : {}),
      }),
      signal,
    });

    if (!response.ok) {
      throw new Error(
        `Ollama request failed with HTTP ${response.status}.`,
      );
    }

    if (!response.body) {
      throw new Error("Ollama returned an empty response stream.");
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();

    let buffer = "";
    let completed = false;

    const processChunk = (line: string): void => {
      const trimmedLine = line.trim();

      if (!trimmedLine) {
        return;
      }

      const chunk = JSON.parse(trimmedLine) as OllamaChatChunk;

      if (chunk.error) {
        throw new Error(chunk.error);
      }

      if (chunk.message?.content) {
        onToken(chunk.message.content);
      }

      if (chunk.done) {
        completed = true;
      }
    };

    try {
      while (!completed) {
        const { value, done } = await reader.read();

        if (done) {
          break;
        }

        buffer += decoder.decode(value, { stream: true });

        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";

        for (const line of lines) {
          processChunk(line);

          if (completed) {
            break;
          }
        }
      }

      buffer += decoder.decode();

      if (buffer.trim() && !completed) {
        processChunk(buffer);
      }

      if (!completed) {
        throw new Error("Ollama stream ended unexpectedly.");
      }
    } finally {
      if (!completed) {
        await reader.cancel().catch(() => undefined);
      }

      reader.releaseLock();
    }
  }
}
