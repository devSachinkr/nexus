
import { useCallback, useEffect, useRef, useState } from "react";

import type {
  ChatMessage,
  CreateChatMessageInput,
} from "../../types/chat";

import {
  saveChatMessage,
  getChatHistory,
  deleteChatHistory,
} from "../../services/chat/chatStorage";

interface UseChatReturn {
  messages: ChatMessage[];
  isLoading: boolean;
  error: string | null;
  addMessage: (
    input: Omit<CreateChatMessageInput, "sessionId">,
  ) => Promise<ChatMessage>;
  clearMessages: () => Promise<void>;
  refreshMessages: () => Promise<void>;
}

export function useChat(sessionId: string): UseChatReturn {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const activeSessionId = useRef(sessionId);
  activeSessionId.current = sessionId;

  // Refresh history without unmounting the existing message list.
  const refreshMessages = useCallback(async () => {
    const requestedSessionId = sessionId;

    if (!requestedSessionId) {
      if (activeSessionId.current === requestedSessionId) {
        setMessages([]);
        setIsLoading(false);
      }
      return;
    }

    setError(null);

    try {
      const history = await getChatHistory(requestedSessionId);

      if (activeSessionId.current === requestedSessionId) {
        setMessages(history);
      }
    } catch (err) {
      if (activeSessionId.current === requestedSessionId) {
        setError(
          err instanceof Error
            ? err.message
            : "Failed to refresh chat history.",
        );
      }
    }
  }, [sessionId]);

  // Load history when the active session changes.
  useEffect(() => {
    let isActive = true;

    setMessages([]);
    setIsLoading(Boolean(sessionId));
    setError(null);

    async function loadHistory() {
      try {
        const history = await getChatHistory(sessionId);

        if (isActive && activeSessionId.current === sessionId) {
          setMessages(history);
        }
      } catch (err) {
        if (isActive && activeSessionId.current === sessionId) {
          setError(
            err instanceof Error
              ? err.message
              : "Failed to load chat history.",
          );
        }
      } finally {
        if (isActive && activeSessionId.current === sessionId) {
          setIsLoading(false);
        }
      }
    }

    if (sessionId) {
      void loadHistory();
    } else {
      setIsLoading(false);
    }

    return () => {
      isActive = false;
    };
  }, [sessionId]);

  const addMessage = useCallback(
    async (
      input: Omit<CreateChatMessageInput, "sessionId">,
    ): Promise<ChatMessage> => {
      const requestedSessionId = sessionId;

      if (!requestedSessionId) {
        throw new Error("No active chat session.");
      }

      setError(null);

      try {
        const savedMessage = await saveChatMessage({
          ...input,
          sessionId: requestedSessionId,
        });

        if (activeSessionId.current === requestedSessionId) {
          setMessages((previous) => [...previous, savedMessage]);
        }

        return savedMessage;
      } catch (err) {
        if (activeSessionId.current === requestedSessionId) {
          setError(
            err instanceof Error
              ? err.message
              : "Failed to save chat message.",
          );
        }

        throw err;
      }
    },
    [sessionId],
  );

  const clearMessages = useCallback(async () => {
    const requestedSessionId = sessionId;

    if (!requestedSessionId) return;

    setError(null);

    try {
      await deleteChatHistory(requestedSessionId);

      if (activeSessionId.current === requestedSessionId) {
        setMessages([]);
      }
    } catch (err) {
      if (activeSessionId.current === requestedSessionId) {
        setError(
          err instanceof Error
            ? err.message
            : "Failed to clear chat history.",
        );
      }

      throw err;
    }
  }, [sessionId]);

  return {
    messages,
    isLoading,
    error,
    addMessage,
    clearMessages,
    refreshMessages,
  };
}
