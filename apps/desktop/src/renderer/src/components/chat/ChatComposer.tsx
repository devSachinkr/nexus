
import { useState, type FormEvent, type KeyboardEvent } from "react";

interface ChatComposerProps {
  models: OllamaModel[];
  selectedModel: string;
  onModelChange: (model: string) => void;
  onSend: (message: string) => Promise<void>;
  onStop: () => void;
  isGenerating: boolean;
  disabled?: boolean;
}

export default function ChatComposer({
  models,
  selectedModel,
  onModelChange,
  onSend,
  onStop,
  isGenerating,
  disabled = false,
}: ChatComposerProps) {
  const [message, setMessage] = useState("");
  const [isSending, setIsSending] = useState(false);

  const canSend =
    message.trim().length > 0 &&
    Boolean(selectedModel) &&
    models.length > 0 &&
    !isGenerating &&
    !isSending &&
    !disabled;

  const handleSend = async () => {
    const content = message.trim();

    if (!content || !canSend) return;

    setIsSending(true);

    try {
      await onSend(content);
      setMessage("");
    } finally {
      setIsSending(false);
    }
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void handleSend();
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (
      event.key === "Enter" &&
      !event.shiftKey &&
      !event.nativeEvent.isComposing
    ) {
      event.preventDefault();
      void handleSend();
    }
  };

  const hasModels = models.length > 0;

  return (
    <form className="nexus-chat-composer" onSubmit={handleSubmit}>
      <textarea
        className="nexus-chat-composer__input"
        value={message}
        onChange={(event) => setMessage(event.target.value)}
        onKeyDown={handleKeyDown}
        placeholder={
          disabled
            ? "Select a session to start chatting..."
            : !hasModels
              ? "Install an Ollama model to start chatting..."
              : "Message NEXUS..."
        }
        rows={1}
        disabled={disabled || !hasModels || isGenerating}
        aria-label="Message input"
      />

      <div className="nexus-chat-composer__footer">
        <div className="nexus-chat-composer__model">
          <span className="nexus-chat-composer__model-icon">
            ◈
          </span>

          <select
            value={selectedModel}
            onChange={(event) => onModelChange(event.target.value)}
            disabled={!hasModels || isGenerating}
            aria-label="Select AI model"
          >
            {!hasModels && <option value="">No models installed</option>}

            {models.map((model) => (
              <option key={model.name} value={model.name}>
                {model.name}
              </option>
            ))}
          </select>
        </div>

        <div className="nexus-chat-composer__actions">
          <span className="nexus-chat-composer__hint">
            Enter to send · Shift + Enter for new line
          </span>

          {isGenerating ? (
            <button
              type="button"
              className="nexus-chat-composer__stop"
              onClick={onStop}
            >
              Stop
            </button>
          ) : (
            <button
              type="submit"
              className="nexus-chat-composer__send"
              disabled={!canSend}
              aria-label="Send message"
            >
              ↑
            </button>
          )}
        </div>
      </div>
    </form>
  );
}
