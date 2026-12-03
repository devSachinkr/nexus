
import { useCallback, useEffect, useRef, useState } from "react";

import type { WorkspaceId } from "../../config/workspaces";
import type { ModelReference } from "../../types/model";

import { useChat } from "../../hooks/chat/useChat";
import { useChatStream } from "../../hooks/chat/useChatStream";
import { saveChatMessage } from "../../services/chat/chatStorage";

import MessageList from "./MessageList";
import ChatComposer from "./ChatComposer";

interface ChatContainerProps {
  sessionId: string;
  workspaceId: WorkspaceId;
  models: AIModel[];
  providerIds: string[];
  selectedModel: ModelReference | null;
  onModelChange: (model: ModelReference) => void;
  onModelsRefresh: () => Promise<void>;
  disabled?: boolean;
}

interface ActiveGeneration {
  sessionId: string;
  providerId: string;
  model: string;
}

interface RetryRequest extends ActiveGeneration {
  workspaceId: WorkspaceId;
  messages: ChatStreamRequest["messages"];
}

export default function ChatContainer({
  sessionId,
  workspaceId,
  models,
  providerIds,
  selectedModel,
  onModelChange,
  onModelsRefresh,
  disabled = false,
}: ChatContainerProps) {
  const {
    messages,
    isLoading,
    error: chatError,
    addMessage,
    refreshMessages,
  } = useChat(sessionId);

  const {
    status,
    streamedContent,
    error: streamError,
    isGenerating,
    activity,
    startGeneration,
    stopGeneration,
  } = useChatStream();

  const [submitError, setSubmitError] = useState<string | null>(null);
  const [retryAvailable, setRetryAvailable] = useState(false);

  const [persistingResponse, setPersistingResponse] = useState<{
    sessionId: string;
    content: string;
  } | null>(null);

  const activeGeneration = useRef<ActiveGeneration | null>(null);
  const retryRequest = useRef<RetryRequest | null>(null);
  const previousSessionId = useRef(sessionId);
  const currentSessionId = useRef(sessionId);
  const scrollContainerRef = useRef<HTMLDivElement>(null);

  currentSessionId.current = sessionId;

  // =========================================
  // SESSION SWITCHING
  // =========================================

  useEffect(() => {
    if (previousSessionId.current !== sessionId) {
      previousSessionId.current = sessionId;

      if (
        activeGeneration.current &&
        activeGeneration.current.sessionId !== sessionId
      ) {
        void stopGeneration();
      }
    }
  }, [sessionId, stopGeneration]);

  // =========================================
  // SEND MESSAGE
  // =========================================

  const handleSend = useCallback(
    async (content: string) => {
      if (
        !sessionId ||
        !selectedModel ||
        !selectedModel.providerId ||
        !selectedModel.modelId ||
        isGenerating ||
        disabled
      ) {
        return;
      }

      const targetSessionId = sessionId;
      const targetProviderId = selectedModel.providerId;
      const targetModel = selectedModel.modelId;
      const targetWorkspaceId = workspaceId;

      setSubmitError(null);

      try {
        const userMessage = await addMessage({
          role: "user",
          content,
        });

        if (currentSessionId.current !== targetSessionId) {
          return;
        }

        activeGeneration.current = {
          sessionId: targetSessionId,
          providerId: targetProviderId,
          model: targetModel,
        };

        const conversation = [...messages, userMessage].map((message) => ({
          role: message.role,
          content: message.content,
        }));

        retryRequest.current = {
          sessionId: targetSessionId,
          providerId: targetProviderId,
          model: targetModel,
          workspaceId: targetWorkspaceId,
          messages: conversation,
        };
        setRetryAvailable(false);

        await startGeneration({
          providerId: targetProviderId,
          model: targetModel,
          messages: conversation,
          workspaceId: targetWorkspaceId,
        });
      } catch (err) {
        activeGeneration.current = null;

        if (currentSessionId.current === targetSessionId) {
          setSubmitError(
            err instanceof Error ? err.message : "Unable to send message.",
          );
        }
      }
    },
    [
      sessionId,
      workspaceId,
      selectedModel,
      isGenerating,
      disabled,
      addMessage,
      messages,
      startGeneration,
    ],
  );

  // =========================================
  // SAVE AI RESPONSE
  // =========================================

  useEffect(() => {
    const isTerminalStatus =
      status === "completed" ||
      status === "cancelled" ||
      status === "error";

    if (!isTerminalStatus) return;

    const generation = activeGeneration.current;

    if (!generation) return;

    const response = streamedContent;

    activeGeneration.current = null;

    if (status === "error") {
      // Keep failed partial output out of history so Retry cannot create
      // duplicate assistant messages for the same user prompt.
      setRetryAvailable(Boolean(retryRequest.current));
      return;
    }

    setRetryAvailable(false);

    if (!response.trim()) return;

    let cancelled = false;

    setPersistingResponse({
      sessionId: generation.sessionId,
      content: response,
    });

    const persistResponse = async () => {
      try {
        await saveChatMessage({
          sessionId: generation.sessionId,
          role: "assistant",
          content: response,
          providerId: generation.providerId,
          model: generation.model,
        });

        if (
          !cancelled &&
          currentSessionId.current === generation.sessionId
        ) {
          await refreshMessages();
        }
      } catch (err) {
        if (
          !cancelled &&
          currentSessionId.current === generation.sessionId
        ) {
          setSubmitError(
            err instanceof Error ? err.message : "Failed to save AI response.",
          );
        }
      } finally {
        if (!cancelled) {
          setPersistingResponse(null);
        }
      }
    };

    void persistResponse();

    return () => {
      cancelled = true;
    };
  }, [status, streamedContent, refreshMessages]);

  const handleRetry = useCallback(async () => {
    const request = retryRequest.current;

    if (!request || isGenerating || currentSessionId.current !== request.sessionId) {
      return;
    }

    setSubmitError(null);
    setRetryAvailable(false);
    activeGeneration.current = {
      sessionId: request.sessionId,
      providerId: request.providerId,
      model: request.model,
    };

    try {
      await startGeneration({
        providerId: request.providerId,
        model: request.model,
        messages: request.messages,
        workspaceId: request.workspaceId,
      });
    } catch (err) {
      activeGeneration.current = null;
      setRetryAvailable(true);
      setSubmitError(
        err instanceof Error ? err.message : "Retry failed. Please try again.",
      );
    }
  }, [isGenerating, startGeneration]);

  // =========================================
  // VISIBLE STATE
  // =========================================

  const visibleError = submitError || streamError || chatError;

  const isCurrentGeneration =
    activeGeneration.current?.sessionId === sessionId;

  const isPersistingCurrentResponse =
    persistingResponse?.sessionId === sessionId;

  const visibleStreamingContent = isCurrentGeneration
    ? streamedContent
    : isPersistingCurrentResponse
      ? persistingResponse.content
      : "";

  const visibleActivity = isCurrentGeneration ? activity : null;

  // =========================================
  // RENDER
  // =========================================

  return (
    <section className="nexus-chat-container">
      <div ref={scrollContainerRef} className="nexus-chat-container__messages">
        <MessageList
          sessionId={sessionId}
          messages={messages}
          isLoading={isLoading}
          streamingContent={visibleStreamingContent}
          isGenerating={
            (isGenerating && isCurrentGeneration) ||
            isPersistingCurrentResponse
          }
          activity={visibleActivity}
          onStop={() => {
            void stopGeneration();
          }}
          scrollContainerRef={scrollContainerRef}
        />
      </div>

      <div className="nexus-chat-container__bottom">
        {visibleError && (
          <div className="nexus-chat-container__error" role="alert">
            <span>{visibleError}</span>
            {retryAvailable && !isGenerating && retryRequest.current?.sessionId === sessionId && (
              <button
                type="button"
                className="nexus-chat-container__retry"
                onClick={() => void handleRetry()}
              >
                Retry
              </button>
            )}
          </div>
        )}

        <ChatComposer
          models={models}
          providerIds={providerIds}
          selectedModel={selectedModel}
          onModelChange={onModelChange}
          onSend={handleSend}
          onModelsRefresh={onModelsRefresh}
          onStop={() => {
            void stopGeneration();
          }}
          isGenerating={isGenerating}
          disabled={
            disabled ||
            isLoading ||
            !sessionId ||
            !selectedModel ||
            models.length === 0
          }
        />

        <p className="nexus-chat-container__disclaimer">
          NEXUS AI can make mistakes. Verify important information.
        </p>
      </div>
    </section>
  );
}
