import { useCallback, useEffect, useRef, useState } from "react";

import type { WorkspaceId } from "../../config/workspaces";

import { useChat } from "../../hooks/chat/useChat";
import { useChatStream } from "../../hooks/chat/useChatStream";
import { saveChatMessage } from "../../services/chat/chatStorage";

import MessageList from "./MessageList";
import ChatComposer from "./ChatComposer";

interface ChatContainerProps {
  sessionId: string;
  workspaceId: WorkspaceId;
  models: OllamaModel[];
  selectedModel: string;
  onModelChange: (model: string) => void;
  disabled?: boolean;
}

interface ActiveGeneration {
  sessionId: string;
  model: string;
}

export default function ChatContainer({
  sessionId,
  workspaceId,
  models,
  selectedModel,
  onModelChange,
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
  const [persistingResponse, setPersistingResponse] = useState<{
    sessionId: string;
    content: string;
  } | null>(null);
  const activeGeneration = useRef<ActiveGeneration | null>(null);
  const previousSessionId = useRef(sessionId);
  const currentSessionId = useRef(sessionId);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  currentSessionId.current = sessionId;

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

  const handleSend = useCallback(
    async (content: string) => {
      if (!sessionId || !selectedModel || isGenerating || disabled) {
        return;
      }

      const targetSessionId = sessionId;
      const targetModel = selectedModel;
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
          model: targetModel,
        };

        const conversation = [...messages, userMessage].map((message) => ({
          role: message.role,
          content: message.content,
        }));

        await startGeneration({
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

  useEffect(() => {
    const isTerminalStatus =
      status === "completed" || status === "cancelled" || status === "error";

    if (!isTerminalStatus) return;

    const generation = activeGeneration.current;

    if (!generation) return;

    const response = streamedContent;

    activeGeneration.current = null;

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
          model: generation.model,
        });

        if (!cancelled && currentSessionId.current === generation.sessionId) {
          await refreshMessages();
        }
      } catch (err) {
        if (!cancelled && currentSessionId.current === generation.sessionId) {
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

  const visibleError = submitError || streamError || chatError;

  const isCurrentGeneration = activeGeneration.current?.sessionId === sessionId;

  const isPersistingCurrentResponse =
    persistingResponse?.sessionId === sessionId;

  const visibleStreamingContent = isCurrentGeneration
    ? streamedContent
    : isPersistingCurrentResponse
      ? persistingResponse.content
      : "";

  const visibleActivity = isCurrentGeneration ? activity : null;

  return (
    <section className="nexus-chat-container">
      <div ref={scrollContainerRef} className="nexus-chat-container__messages">
        <MessageList
          sessionId={sessionId}
          messages={messages}
          isLoading={isLoading}
          streamingContent={visibleStreamingContent}
          isGenerating={
            (isGenerating && isCurrentGeneration) || isPersistingCurrentResponse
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
          </div>
        )}

        <ChatComposer
          models={models}
          selectedModel={selectedModel}
          onModelChange={onModelChange}
          onSend={handleSend}
          onStop={() => {
            void stopGeneration();
          }}
          isGenerating={isGenerating}
          disabled={disabled || isLoading || !sessionId || models.length === 0}
        />

        <p className="nexus-chat-container__disclaimer">
          NEXUS AI can make mistakes. Verify important information.
        </p>
      </div>
    </section>
  );
}
