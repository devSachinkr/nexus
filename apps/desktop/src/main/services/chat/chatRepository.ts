
import { randomUUID } from "node:crypto";
import { getDatabase } from "../../database/database";

export type ChatRole = "user" | "assistant";

export interface ChatMessage {
  id: string;
  sessionId: string;
  role: ChatRole;
  content: string;
  createdAt: number;
  model?: string;
  providerId?: string;
}

export interface CreateChatMessageInput {
  sessionId: string;
  role: ChatRole;
  content: string;
  model?: string;
  providerId?: string;
}

function validateMessageInput(input: CreateChatMessageInput): void {
  if (!input.sessionId.trim()) {
    throw new Error("Session ID is required.");
  }

  if (input.role !== "user" && input.role !== "assistant") {
    throw new Error("Invalid chat message role.");
  }

  if (typeof input.content !== "string" || input.content.length === 0) {
    throw new Error("Message content cannot be empty.");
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
  };

  const statement = database.prepare(`
    INSERT INTO chat_messages (
      id,
      session_id,
      role,
      content,
      created_at,
      model,
      provider_id
    )
    VALUES (
      @id,
      @sessionId,
      @role,
      @content,
      @createdAt,
      @model,
      @providerId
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
      provider_id AS providerId
    FROM chat_messages
    WHERE session_id = ?
    ORDER BY created_at ASC, id ASC
  `);

  return statement.all(sessionId) as ChatMessage[];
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
