
import type { WebContents } from "electron";

import {
  streamChatCompletion,
  type OllamaChatMessage,
} from "./chatService";

import { composePrompt } from "../ai/prompts/promptComposer";
import type { WorkspaceId } from "../ai/prompts/types";

interface ChatStreamRequest {
  requestId: string;
  model: string;
  messages: OllamaChatMessage[];
  workspaceId?: WorkspaceId;
}

interface ActiveStream {
  controller: AbortController;
  ownerId: number;
}

const activeStreams = new Map<string, ActiveStream>();

const VALID_WORKSPACES: WorkspaceId[] = [
  "general-ai",
  "app-builder",
  "design-studio",
  "presentations",
];

function sendStreamEvent(
  sender: WebContents,
  channel: string,
  payload: Record<string, unknown>,
): void {
  if (!sender.isDestroyed()) {
    sender.send(channel, payload);
  }
}

export function startChatStream(
  sender: WebContents,
  request: ChatStreamRequest,
): void {
  const { requestId, model, messages } = request;

  if (!requestId?.trim()) {
    throw new Error("A valid stream request ID is required.");
  }

  if (activeStreams.has(requestId)) {
    throw new Error("A stream with this request ID already exists.");
  }

  if (!Array.isArray(messages) || messages.length === 0) {
    throw new Error("At least one chat message is required.");
  }

  // Never trust a system prompt supplied by the renderer.
  const conversationMessages = messages.filter(
    (message) =>
      message.role === "user" || message.role === "assistant",
  );

  const lastUserMessage = [...conversationMessages]
    .reverse()
    .find((message) => message.role === "user");

  if (!lastUserMessage?.content.trim()) {
    throw new Error("A valid user message is required.");
  }

  const workspaceId = request.workspaceId ?? "general-ai";

  if (!VALID_WORKSPACES.includes(workspaceId)) {
    throw new Error("Invalid workspace selected.");
  }

  // Compose the system prompt inside the trusted Main Process.
  const composedPrompt = composePrompt({
    workspaceId,
    modelName: model,
    userMessage: lastUserMessage.content,
  });

  const messagesWithSystemPrompt: OllamaChatMessage[] = [
    {
      role: "system",
      content: composedPrompt.systemPrompt,
    },
    ...conversationMessages,
  ];

  const controller = new AbortController();

  activeStreams.set(requestId, {
    controller,
    ownerId: sender.id,
  });

  void (async () => {
    try {
      await streamChatCompletion(
        model,
        messagesWithSystemPrompt,
        controller.signal,
        (token) => {
          sendStreamEvent(sender, "chat:stream-token", {
            requestId,
            token,
          });
        },
      );

      sendStreamEvent(sender, "chat:stream-complete", {
        requestId,
      });
    } catch (error) {
      const cancelled = controller.signal.aborted;

      sendStreamEvent(sender, "chat:stream-error", {
        requestId,
        error: cancelled
          ? "Generation cancelled."
          : error instanceof Error
            ? error.message
            : "An unexpected streaming error occurred.",
        cancelled,
      });
    } finally {
      const activeStream = activeStreams.get(requestId);

      if (activeStream?.controller === controller) {
        activeStreams.delete(requestId);
      }
    }
  })();
}

export function stopChatStream(
  sender: WebContents,
  requestId: string,
): boolean {
  const stream = activeStreams.get(requestId);

  if (!stream || stream.ownerId !== sender.id) {
    return false;
  }

  stream.controller.abort();

  return true;
}

export function stopAllChatStreams(sender: WebContents): void {
  for (const [requestId, stream] of activeStreams) {
    if (stream.ownerId === sender.id) {
      stream.controller.abort();
      activeStreams.delete(requestId);
    }
  }
}
