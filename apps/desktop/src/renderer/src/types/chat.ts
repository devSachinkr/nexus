import type { ProviderImageAttachment } from "../../../main/providers/core/types";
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

export interface ChatHistoryResult {
  success: boolean;
  messages: ChatMessage[];
  error?: string;
}

export type ChatGenerationState =
  | "idle"
  | "generating"
  | "error";
