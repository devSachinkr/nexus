
import type { WebContents } from "electron";

import type { ProviderManager } from "../../providers/core/providerManager";
import type {
  ChatCompletionRequest,
  ProviderImageAttachment,
} from "../../providers/core/types";

import { composePrompt } from "../ai/prompts/promptComposer";
import type { WorkspaceId } from "../ai/prompts/types";

interface ChatStreamRequest {
  requestId: string;
  model: string;
  providerId?: string;

  messages: {
    role: "user" | "assistant";
    content: string;
    attachments?: ProviderImageAttachment[];
  }[];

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
  providerManager: ProviderManager,
): void {
  const { requestId, model, messages } = request;
  const providerId = request.providerId ?? "ollama";

  if (!requestId?.trim()) {
    throw new Error("A valid stream request ID is required.");
  }

  if (activeStreams.has(requestId)) {
    throw new Error("A stream with this request ID already exists.");
  }

  if (!providerId.trim() || !model.trim()) {
    throw new Error("A valid provider and model must be selected.");
  }

  if (!Array.isArray(messages) || messages.length === 0) {
    throw new Error("At least one chat message is required.");
  }

  const conversationMessages = messages.filter(
    (message) =>
      message.role === "user" || message.role === "assistant",
  );

  const lastUserMessage = [...conversationMessages]
    .reverse()
    .find((message) => message.role === "user");

  if (
  !lastUserMessage ||
  (!lastUserMessage.content.trim() &&
    !lastUserMessage.attachments?.length)
) {
  throw new Error("A valid user message is required.");
}

  const workspaceId = request.workspaceId ?? "general-ai";

  if (!VALID_WORKSPACES.includes(workspaceId)) {
    throw new Error("Invalid workspace selected.");
  }

 const composedPrompt = composePrompt({
  workspaceId,
  providerId,
  modelName: model,
  userMessage: lastUserMessage.content,
});
  const chatRequest: ChatCompletionRequest = {
    model: {
      providerId,
      modelId: model,
    },
    messages: [
      {
        role: "system",
        content: composedPrompt.systemPrompt,
      },
      ...conversationMessages,
    ],
  };

  const controller = new AbortController();

  activeStreams.set(requestId, {
    controller,
    ownerId: sender.id,
  });

  void (async () => {
    try {
      await providerManager.streamChat(
        chatRequest,
        controller.signal,
        (token) => {
          sendStreamEvent(sender, "chat:stream-token", {
            requestId,
            token,
          });
        },
        (activity) => {
          sendStreamEvent(sender, "chat:stream-activity", {
            requestId,
            ...activity,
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
