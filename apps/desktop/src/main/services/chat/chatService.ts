
export interface OllamaChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

interface OllamaChatResponse {
  model?: string;
  message?: {
    role?: string;
    content?: string;
  };
  done?: boolean;
  error?: string;
}

const OLLAMA_BASE_URL = "http://127.0.0.1:11434";

export async function streamChatCompletion(
  model: string,
  messages: OllamaChatMessage[],
  signal: AbortSignal,
  onToken: (token: string) => void,
): Promise<void> {
  if (!model.trim()) {
    throw new Error("An AI model must be selected.");
  }

  if (messages.length === 0) {
    throw new Error("At least one message is required.");
  }

  const response = await fetch(`${OLLAMA_BASE_URL}/api/chat`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/x-ndjson",
    },
    body: JSON.stringify({
      model,
      messages,
      stream: true,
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
        const trimmedLine = line.trim();

        if (!trimmedLine) {
          continue;
        }

        const chunk = JSON.parse(trimmedLine) as OllamaChatResponse;

        if (chunk.error) {
          throw new Error(chunk.error);
        }

        const content = chunk.message?.content;

        if (content) {
          onToken(content);
        }

        if (chunk.done) {
          completed = true;
          break;
        }
      }
    }

    buffer += decoder.decode();

    if (buffer.trim() && !completed) {
      const finalChunk = JSON.parse(buffer) as OllamaChatResponse;

      if (finalChunk.error) {
        throw new Error(finalChunk.error);
      }

      const content = finalChunk.message?.content;

      if (content) {
        onToken(content);
      }

      completed = Boolean(finalChunk.done);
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
