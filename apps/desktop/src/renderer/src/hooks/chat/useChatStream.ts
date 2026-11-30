
import { useCallback, useEffect, useRef, useState } from "react";

import { useProcessActivity } from "../activity/useProcessActivity";
import type { ActivityStep } from "../../components/activity/ProcessActivity";

type StreamStatus =
  | "idle"
  | "generating"
  | "completed"
  | "cancelled"
  | "error";

interface StartChatStreamInput {
  providerId: string;
  model: string;
  messages: ChatStreamRequest["messages"];
  workspaceId: WorkspaceId;
}

interface UseChatStreamReturn {
  status: StreamStatus;
  streamedContent: string;
  error: string | null;
  isGenerating: boolean;
  activity: ReturnType<typeof useProcessActivity>["activity"];
  startGeneration: (input: StartChatStreamInput) => Promise<void>;
  stopGeneration: () => Promise<void>;
  resetGeneration: () => void;
}

const createActivitySteps = (): ActivityStep[] => [
  {
    id: "submit-request",
    label: "Submitting request to AI provider",
    status: "running",
  },
  {
    id: "waiting-response",
    label: "Waiting for model response",
    status: "pending",
  },
  {
    id: "generating-response",
    label: "Generating response",
    status: "pending",
  },
];

export function useChatStream(): UseChatStreamReturn {
  const [status, setStatus] = useState<StreamStatus>("idle");
  const [streamedContent, setStreamedContent] = useState("");
  const [error, setError] = useState<string | null>(null);

  const activeRequestId = useRef<string | null>(null);
  const receivedFirstToken = useRef(false);

  const {
    activity,
    startActivity,
    updateStep,
    completeActivity,
    failActivity,
    cancelActivity,
    resetActivity,
  } = useProcessActivity();

  useEffect(() => {
    const unsubscribeToken = window.nexus.chat.onStreamToken((event) => {
      if (event.requestId !== activeRequestId.current) return;

      if (!receivedFirstToken.current) {
        receivedFirstToken.current = true;

        updateStep("waiting-response", "completed");
        updateStep("generating-response", "running");
      }

      setStreamedContent((previous) => previous + event.token);
    });

    const unsubscribeComplete = window.nexus.chat.onStreamComplete((event) => {
      if (event.requestId !== activeRequestId.current) return;

      activeRequestId.current = null;

      if (!receivedFirstToken.current) {
        updateStep("waiting-response", "completed");
      }

      updateStep("generating-response", "completed");
      completeActivity();

      setStatus("completed");
    });

    const unsubscribeError = window.nexus.chat.onStreamError((event) => {
      if (event.requestId !== activeRequestId.current) return;

      activeRequestId.current = null;

      if (event.cancelled) {
        cancelActivity();
        setStatus("cancelled");
      } else {
        updateStep(
          receivedFirstToken.current
            ? "generating-response"
            : "waiting-response",
          "error",
          event.error,
        );

        failActivity();
        setError(event.error);
        setStatus("error");
      }
    });

    return () => {
      const requestId = activeRequestId.current;

      if (requestId) {
        void window.nexus.chat.stopStream(requestId);
        activeRequestId.current = null;
      }

      unsubscribeToken();
      unsubscribeComplete();
      unsubscribeError();
    };
  }, [
    updateStep,
    completeActivity,
    cancelActivity,
    failActivity,
  ]);

  const startGeneration = useCallback(
    async ({
      providerId,
      model,
      messages,
      workspaceId,
    }: StartChatStreamInput): Promise<void> => {
      if (activeRequestId.current) {
        throw new Error("A chat generation is already running.");
      }

      if (
        !providerId.trim() ||
        !model.trim() ||
        messages.length === 0
      ) {
        throw new Error(
          "A provider, model and at least one message are required.",
        );
      }

      const requestId = crypto.randomUUID();

      activeRequestId.current = requestId;
      receivedFirstToken.current = false;

      setStreamedContent("");
      setError(null);
      setStatus("generating");

      startActivity({
        title: "Generating AI response",
        steps: createActivitySteps(),
      });

      try {
        const result = await window.nexus.chat.startStream({
          requestId,
          providerId,
          model,
          messages,
          workspaceId,
        });

        if (!result.success) {
          throw new Error("Failed to start chat generation.");
        }

        updateStep("submit-request", "completed");
        updateStep("waiting-response", "running");
      } catch (err) {
        if (activeRequestId.current === requestId) {
          activeRequestId.current = null;

          updateStep(
            "submit-request",
            "error",
            err instanceof Error
              ? err.message
              : "Unable to start AI generation.",
          );

          failActivity();

          setError(
            err instanceof Error
              ? err.message
              : "Unable to start AI generation.",
          );

          setStatus("error");
        }

        throw err;
      }
    },
    [startActivity, updateStep, failActivity],
  );

  const stopGeneration = useCallback(async (): Promise<void> => {
    const requestId = activeRequestId.current;

    if (!requestId) return;

    try {
      const result = await window.nexus.chat.stopStream(requestId);

      if (!result.success) {
        throw new Error("Unable to stop the active generation.");
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Failed to stop generation.",
      );
    }
  }, []);

  const resetGeneration = useCallback(() => {
    if (activeRequestId.current) return;

    setStatus("idle");
    setStreamedContent("");
    setError(null);
    receivedFirstToken.current = false;

    resetActivity();
  }, [resetActivity]);

  return {
    status,
    streamedContent,
    error,
    isGenerating: status === "generating",
    activity,
    startGeneration,
    stopGeneration,
    resetGeneration,
  };
}
