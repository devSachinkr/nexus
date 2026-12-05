
import { randomUUID } from "node:crypto";
import { getDatabase } from "../../database/database";
import type { ProviderImageAttachment } from "../../providers/core/types";

export type ChatRole = "user" | "assistant";

export interface ChatMessage {
  id: string;
  sessionId: string;
  role: ChatRole;
  content: string;
  createdAt: number;
  model?: string;
  providerId?: string;
  attachments?: ProviderImageAttachment[];
}

export interface CreateChatMessageInput {
  sessionId: string;
  role: ChatRole;
  content: string;
  model?: string;
  providerId?: string;
  attachments?: ProviderImageAttachment[];
}

function validateMessageInput(input: CreateChatMessageInput): void {
  if (!input.sessionId.trim()) {
    throw new Error("Session ID is required.");
  }

  if (input.role !== "user" && input.role !== "assistant") {
    throw new Error("Invalid chat message role.");
  }

  if (typeof input.content !== "string") {
    throw new Error("Invalid message content.");
  }

  if (
    input.attachments !== undefined &&
    !Array.isArray(input.attachments)
  ) {
    throw new Error("Invalid message attachments.");
  }

  const hasAttachments = (input.attachments?.length ?? 0) > 0;

  if (!input.content.trim() && !hasAttachments) {
    throw new Error("Message content or an attachment is required.");
  }

  if (input.role === "assistant" && hasAttachments) {
    throw new Error("Assistant messages cannot contain image attachments.");
  }

  if (input.model !== undefined && typeof input.model !== "string") {
    throw new Error("Invalid model name.");
  }

  if (
    input.providerId !== undefined &&
    (typeof input.providerId !== "string" ||
      !input.providerId.trim() ||
      input.providerId.length > 128)
  ) {
    throw new Error("Invalid provider ID.");
  }
}

export function saveMessage(input: CreateChatMessageInput): ChatMessage {
  validateMessageInput(input);

  const database = getDatabase();

  const message: ChatMessage = {
    id: randomUUID(),
    sessionId: input.sessionId,
    role: input.role,
    content: input.content,
    createdAt: Date.now(),
    ...(input.model ? { model: input.model } : {}),
    ...(input.providerId ? { providerId: input.providerId } : {}),
    ...(input.attachments?.length
      ? { attachments: input.attachments }
      : {}),
  };

  const statement = database.prepare(`
    INSERT INTO chat_messages (
      id,
      session_id,
      role,
      content,
      created_at,
      model,
      provider_id,
      attachments
    )
    VALUES (
      @id,
      @sessionId,
      @role,
      @content,
      @createdAt,
      @model,
      @providerId,
      @attachments
    )
  `);

  statement.run({
    id: message.id,
    sessionId: message.sessionId,
    role: message.role,
    content: message.content,
    createdAt: message.createdAt,
    model: message.model ?? null,
    providerId: message.providerId ?? null,
    attachments: message.attachments
      ? JSON.stringify(message.attachments)
      : null,
  });

  return message;
}

export function getMessagesBySession(sessionId: string): ChatMessage[] {
  if (!sessionId.trim()) {
    throw new Error("Session ID is required.");
  }

  const database = getDatabase();

  const statement = database.prepare(`
    SELECT
      id,
      session_id AS sessionId,
      role,
      content,
      created_at AS createdAt,
      model,
      provider_id AS providerId,
      attachments
    FROM chat_messages
    WHERE session_id = ?
    ORDER BY created_at ASC, id ASC
  `);

  const rows = statement.all(sessionId) as Array<
    Omit<ChatMessage, "attachments"> & {
      attachments: string | null;
    }
  >;

  return rows.map(({ attachments, ...message }) => {
    if (!attachments) {
      return message;
    }

    try {
      const parsed: unknown = JSON.parse(attachments);

      return {
        ...message,
        ...(Array.isArray(parsed)
          ? { attachments: parsed as ProviderImageAttachment[] }
          : {}),
      };
    } catch {
      return message;
    }
  });
}

export function deleteMessagesBySession(sessionId: string): number {
  if (!sessionId.trim()) {
    throw new Error("Session ID is required.");
  }

  const database = getDatabase();

  const statement = database.prepare(`
    DELETE FROM chat_messages
    WHERE session_id = ?
  `);

  const result = statement.run(sessionId);

  return result.changes;
}
