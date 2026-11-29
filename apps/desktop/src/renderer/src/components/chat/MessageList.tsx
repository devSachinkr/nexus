
import { useEffect, useRef, useState } from "react";

import type { ChatMessage } from "../../types/chat";
import MessageItem from "./MessageItem";
import ProcessActivity from "../activity/ProcessActivity";

import type { ProcessActivityState } from "../../hooks/activity/useProcessActivity";

interface MessageListProps {
  sessionId: string;
  messages: ChatMessage[];
  isLoading: boolean;
  streamingContent: string;
  isGenerating: boolean;
  activity: ProcessActivityState | null;
  onStop: () => void;
  scrollContainerRef: React.RefObject<HTMLDivElement | null>;
}

const BOTTOM_THRESHOLD = 100;

export default function MessageList({
  sessionId,
  messages,
  isLoading,
  streamingContent,
  isGenerating,
  activity,
  onStop,
  scrollContainerRef,
}: MessageListProps) {
  const autoFollowRef = useRef(true);
  const previousSessionRef = useRef(sessionId);

  const [showScrollButton, setShowScrollButton] = useState(false);

  // Detect manual scrolling on the ACTUAL scroll container.
  useEffect(() => {
    const container = scrollContainerRef.current;

    if (!container) return;

    const handleScroll = () => {
      const distanceFromBottom =
        container.scrollHeight -
        container.scrollTop -
        container.clientHeight;

      const isNearBottom = distanceFromBottom <= BOTTOM_THRESHOLD;

      autoFollowRef.current = isNearBottom;
      setShowScrollButton(!isNearBottom);
    };

    container.addEventListener("scroll", handleScroll, {
      passive: true,
    });

    return () => {
      container.removeEventListener("scroll", handleScroll);
    };
  }, [scrollContainerRef]);

  // Auto-scroll only if the user was already following the conversation.
  useEffect(() => {
    const container = scrollContainerRef.current;

    if (!container || !autoFollowRef.current) return;

    container.scrollTop = container.scrollHeight;
  }, [
    messages,
    streamingContent,
    activity,
    isGenerating,
    scrollContainerRef,
  ]);

  // Reset scrolling behavior when switching sessions.
  useEffect(() => {
    if (previousSessionRef.current === sessionId) return;

    previousSessionRef.current = sessionId;

    autoFollowRef.current = true;
    setShowScrollButton(false);
  }, [sessionId]);

  const scrollToBottom = () => {
    const container = scrollContainerRef.current;

    if (!container) return;

    autoFollowRef.current = true;
    setShowScrollButton(false);

    container.scrollTo({
      top: container.scrollHeight,
      behavior: "smooth",
    });
  };

  if (isLoading) {
    return (
      <div className="chat-list-state">
        <div className="chat-list-loader" />
        <span>Loading conversation...</span>
      </div>
    );
  }

  const streamingMessage: ChatMessage | null =
    isGenerating && streamingContent
      ? {
          id: "active-stream",
          sessionId,
          role: "assistant",
          content: streamingContent,
          createdAt: Date.now(),
        }
      : null;

  return (
    <div className="chat-message-list">
      {messages.length === 0 && !streamingMessage && (
        <div className="chat-empty-state">
          <div className="chat-empty-symbol">N</div>

          <h2>Let's build something.</h2>

          <p>
            Ask NEXUS a question, explore an idea, or start
            working on your project.
          </p>
        </div>
      )}

      {messages.map((message) => (
        <MessageItem
          key={message.id}
          message={message}
        />
      ))}

      {activity && (
        <ProcessActivity
          title={activity.title}
          status={activity.status}
          steps={activity.steps}
          onStop={isGenerating ? onStop : undefined}
        />
      )}

      {streamingMessage && (
        <MessageItem
          message={streamingMessage}
          isStreaming
        />
      )}

      {showScrollButton && (
        <button
          type="button"
          className="chat-scroll-bottom"
          onClick={scrollToBottom}
          aria-label="Scroll to latest message"
          title="Scroll to latest message"
        >
          ↓
        </button>
      )}
    </div>
  );
}
