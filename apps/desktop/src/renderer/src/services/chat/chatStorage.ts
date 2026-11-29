
import type {
  ChatMessage,
  CreateChatMessageInput,
} from "../../types/chat";

export async function saveChatMessage(
  input: CreateChatMessageInput,
): Promise<ChatMessage> {
  return window.nexus.chat.saveMessage(input);
}

export async function getChatHistory(
  sessionId: string,
): Promise<ChatMessage[]> {
  return window.nexus.chat.getMessages(sessionId);
}

export async function deleteChatHistory(
  sessionId: string,
): Promise<number> {
  return window.nexus.chat.deleteMessages(sessionId);
}
