import type {
  ProviderConfiguration,
  ProviderHealth,
  ModelPullProgress,
} from "../../core/types";

export interface OllamaModel {
  name: string;
  model: string;
  size: number;
  modified_at: string;
  digest: string;
}

export interface OllamaModelDetails {
  family?: string;
  families?: string[];
  architecture?: string;
  format?: string;
  parameterSize?: string;
  parameterCount?: number;
  quantization?: string;
  fileType?: number;
  contextLength?: number;
  capabilities?: string[];
  layerCount?: number;
  attentionHeads?: number;
  keyValueHeads?: number;
  embeddingLength?: number;
}

interface OllamaTagsResponse {
  models: OllamaModel[];
}

interface OllamaShowResponse {
  modelfile?: string;
  parameters?: string;
  template?: string;
  details?: {
    parent_model?: string;
    format?: string;
    family?: string;
    families?: string[];
    parameter_size?: string;
    quantization_level?: string;
  };
  model_info?: Record<string, unknown>;
  capabilities?: string[];
}

interface OllamaVersionResponse {
  version: string;
}

interface OllamaChatChunk {
  message?: {
    role?: string;
    content?: string;
    thinking?: string;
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
interface OllamaPullChunk {
  status?: string;
  digest?: string;
  total?: number;
  completed?: number;
  error?: string;
}
interface OllamaDeleteResponse {
  status: string;
}
export interface OllamaChatRequest {
  model: string;
  messages: Array<{
    role: "system" | "user" | "assistant";
    content: string;
    images?: string[];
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

  private async post<T>(
    endpoint: string,
    body: Record<string, unknown>,
  ): Promise<T> {
    const response = await fetch(`${this.baseUrl}${endpoint}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify(body),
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
        const result =
          await this.request<OllamaVersionResponse>("/api/version");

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
  private async delete(
    endpoint: string,
    body: Record<string, unknown>,
  ): Promise<void> {
    const response = await fetch(`${this.baseUrl}${endpoint}`, {
      method: "DELETE",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(this.timeoutMs),
    });

    if (!response.ok) {
      throw new Error(`Ollama returned HTTP ${response.status}.`);
    }

    // Ollama's DELETE /api/delete may return an empty success body.
    // A successful HTTP status is the confirmation; do not parse JSON here.
  }

  async deleteModel(model: string): Promise<void> {
    if (!model.trim()) {
      throw new Error("An AI model must be selected.");
    }

    await this.delete("/api/delete", { model });
  }

  async pullModel(
    model: string,
    operationId: string,
    signal: AbortSignal,
    onProgress: (progress: ModelPullProgress) => void,
  ): Promise<void> {
    if (!model.trim()) {
      throw new Error("An AI model must be selected.");
    }

    if (!operationId.trim()) {
      throw new Error("Invalid model download operation ID.");
    }

    if (signal.aborted) {
      throw new Error("Model download was cancelled.");
    }

    const modelReference = {
      providerId: "ollama",
      modelId: model,
    };

    const response = await fetch(`${this.baseUrl}/api/pull`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/x-ndjson",
      },
      body: JSON.stringify({
        model,
        stream: true,
      }),
      signal,
    });

    if (!response.ok) {
      throw new Error(
        `Ollama model download failed with HTTP ${response.status}.`,
      );
    }

    if (!response.body) {
      throw new Error("Ollama returned an empty download stream.");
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

      const chunk = JSON.parse(trimmedLine) as OllamaPullChunk;

      if (chunk.error) {
        throw new Error(chunk.error);
      }

      const statusMessage = chunk.status ?? "Downloading model";

      const status =
        statusMessage === "success"
          ? "completed"
          : statusMessage.toLowerCase().includes("verifying")
            ? "verifying"
            : typeof chunk.total === "number" &&
                Number.isFinite(chunk.total) &&
                typeof chunk.completed === "number" &&
                Number.isFinite(chunk.completed)
              ? "downloading"
              : "starting";

      const progress: ModelPullProgress = {
        operationId,
        model: modelReference,
        status,
        statusMessage,
        ...(typeof chunk.completed === "number" &&
        Number.isFinite(chunk.completed) &&
        chunk.completed >= 0
          ? { completedBytes: chunk.completed }
          : {}),
        ...(typeof chunk.total === "number" &&
        Number.isFinite(chunk.total) &&
        chunk.total >= 0
          ? { totalBytes: chunk.total }
          : {}),
      };

      onProgress(progress);

      if (status === "completed") {
        completed = true;
      }
    };

    try {
      onProgress({
        operationId,
        model: modelReference,
        status: "starting",
        statusMessage: "Starting model download",
      });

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
        throw new Error("Ollama download stream ended unexpectedly.");
      }
    } finally {
      if (!completed) {
        await reader.cancel().catch(() => undefined);
      }

      reader.releaseLock();
    }
  }

  async getModelDetails(
    model: string,
  ): Promise<OllamaModelDetails | undefined> {
    if (!model.trim()) {
      throw new Error("An AI model must be selected.");
    }

    try {
      const response = await this.post<OllamaShowResponse>("/api/show", {
        model,
      });

      const details = response.details;
      const modelInfo = response.model_info ?? {};

      const contextEntries = Object.entries(modelInfo).filter(
        ([key, value]) =>
          key.endsWith(".context_length") &&
          typeof value === "number" &&
          Number.isFinite(value),
      );

      const contextLength =
        contextEntries.length > 0
          ? Math.max(...contextEntries.map(([, value]) => value as number))
          : undefined;

      const architecture =
        typeof modelInfo["general.architecture"] === "string"
          ? (modelInfo["general.architecture"] as string)
          : undefined;

      const rawParameterCount = modelInfo["general.parameter_count"];
      const parameterCount =
        typeof rawParameterCount === "number" &&
        Number.isFinite(rawParameterCount) &&
        rawParameterCount > 0
          ? rawParameterCount
          : undefined;

      const rawFileType = modelInfo["general.file_type"];
      const fileType =
        typeof rawFileType === "number" &&
        Number.isFinite(rawFileType) &&
        rawFileType >= 0
          ? rawFileType
          : undefined;

      const readArchitectureNumber = (suffix: string): number | undefined => {
        if (!architecture) return undefined;

        const value = modelInfo[`${architecture}.${suffix}`];

        return typeof value === "number" && Number.isFinite(value) && value > 0
          ? value
          : undefined;
      };

      const layerCount = readArchitectureNumber("block_count");
      const attentionHeads = readArchitectureNumber("attention.head_count");
      const keyValueHeads = readArchitectureNumber("attention.head_count_kv");
      const embeddingLength = readArchitectureNumber("embedding_length");

      const capabilities = Array.isArray(response.capabilities)
        ? response.capabilities.filter(
            (capability): capability is string =>
              typeof capability === "string",
          )
        : undefined;

      return {
        family: details?.family,
        families: details?.families,
        capabilities,
        architecture,
        format: details?.format,
        parameterSize: details?.parameter_size,
        parameterCount,
        quantization: details?.quantization_level,
        fileType,
        contextLength,
        layerCount,
        attentionHeads,
        keyValueHeads,
        embeddingLength,
      };
    } catch {
      // Model details are optional.
      // Discovery must continue even if /api/show is unavailable.
      return undefined;
    }
  }

  async streamChat(
    request: OllamaChatRequest,
    signal: AbortSignal,
    onToken: (token: string) => void,
    onActivity?: (activity: { type: "thinking"; detail?: string }) => void,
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
        keep_alive: "5m",
        ...(request.options ? { options: request.options } : {}),
      }),
      signal,
    });

    if (!response.ok) {
      throw new Error(`Ollama request failed with HTTP ${response.status}.`);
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

      // Ollama exposes a separate `thinking` field only for models/providers
      // that explicitly support reasoning output. Never infer hidden thoughts.
      if (chunk.message?.thinking) {
        onActivity?.({
          type: "thinking",
          detail: "Model is returning a thinking stream.",
        });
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
