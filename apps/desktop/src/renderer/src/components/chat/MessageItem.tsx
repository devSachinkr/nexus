
import { useState } from "react";

import type { ChatMessage } from "../../types/chat";
import MarkdownMessage from "./MarkdownMessage";

interface MessageItemProps {
  message: ChatMessage;
  isStreaming?: boolean;
}

export default function MessageItem({
  message,
  isStreaming = false,
}: MessageItemProps) {
  const [copied, setCopied] = useState(false);

  const isUser = message.role === "user";

  const formattedTime = new Date(
    message.createdAt,
  ).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(message.content);
      setCopied(true);

      window.setTimeout(() => {
        setCopied(false);
      }, 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <article
      className={`chat-message chat-message--${message.role}`}
    >
      <div className="chat-message__avatar">
        {isUser ? "U" : "N"}
      </div>

      <div className="chat-message__main">
        <div className="chat-message__header">
          <div className="chat-message__identity">
            <strong>
              {isUser ? "You" : "NEXUS"}
            </strong>

            {!isUser && message.model && (
              <span className="chat-message__model">
                {message.model}
              </span>
            )}
          </div>

          <span className="chat-message__time">
            {formattedTime}
          </span>
        </div>

        <div className="chat-message__content">
          {isUser ? (
            <div className="chat-message__user-text">
              {message.content}
            </div>
          ) : (
            <MarkdownMessage content={message.content} />
          )}

          {isStreaming && (
            <span
              className="chat-message__stream-cursor"
              aria-label="Generating response"
            />
          )}
        </div>

        {!isUser && message.content && (
          <div className="chat-message__actions">
            <button
              type="button"
              onClick={handleCopy}
              className="chat-message__action"
              aria-label="Copy message"
            >
              {copied ? "Copied" : "Copy"}
            </button>
          </div>
        )}
      </div>
    </article>
  );
}
