
import { useCallback, useState } from "react";

import type {
  ActivityStep,
  ActivityStepStatus,
  ProcessStatus,
} from "../../components/activity/ProcessActivity";

export interface ProcessActivityState {
  title: string;
  status: ProcessStatus;
  steps: ActivityStep[];
}

interface StartActivityInput {
  title: string;
  steps: ActivityStep[];
}

export function useProcessActivity() {
  const [activity, setActivity] =
    useState<ProcessActivityState | null>(null);

  const startActivity = useCallback(
    ({ title, steps }: StartActivityInput) => {
      setActivity({
        title,
        status: "running",
        steps: steps.map((step) => ({
          ...step,
          status: "pending",
        })),
      });
    },
    [],
  );

  const addStep = useCallback((step: ActivityStep) => {
    setActivity((current) => {
      if (!current || current.status !== "running" || current.steps.some((item) => item.id === step.id)) {
        return current;
      }
      const steps = [...current.steps];
      const generatingIndex = steps.findIndex((item) => item.id === "generating-response");
      if (generatingIndex >= 0) steps.splice(generatingIndex, 0, step);
      else steps.push(step);
      return { ...current, steps };
    });
  }, []);

  const updateTitle = useCallback((title: string) => {
    setActivity((current) =>
      current && current.status === "running" ? { ...current, title } : current,
    );
  }, []);

  const updateStep = useCallback(
    (
      stepId: string,
      status: ActivityStepStatus,
      detail?: string,
    ) => {
      setActivity((current) => {
        if (!current || current.status !== "running") {
          return current;
        }

        const stepExists = current.steps.some(
          (step) => step.id === stepId,
        );

        if (!stepExists) {
          return current;
        }

        return {
          ...current,
          steps: current.steps.map((step) =>
            step.id === stepId
              ? {
                  ...step,
                  status,
                  ...(detail !== undefined ? { detail } : {}),
                }
              : step,
          ),
          status: status === "error" ? "error" : current.status,
        };
      });
    },
    [],
  );

  const completeActivity = useCallback(() => {
    setActivity((current) => {
      if (!current || current.status !== "running") {
        return current;
      }

      return {
        ...current,
        status: "completed",
        steps: current.steps.map((step) =>
          step.status === "running"
            ? { ...step, status: "completed" }
            : step,
        ),
      };
    });
  }, []);

  const failActivity = useCallback(() => {
    setActivity((current) => {
      if (!current || current.status !== "running") {
        return current;
      }

      return {
        ...current,
        status: "error",
      };
    });
  }, []);

  const cancelActivity = useCallback(() => {
    setActivity((current) => {
      if (!current || current.status !== "running") {
        return current;
      }

      return {
        ...current,
        status: "cancelled",
        steps: current.steps.map((step) =>
          step.status === "running"
            ? { ...step, status: "cancelled" }
            : step,
        ),
      };
    });
  }, []);

  const resetActivity = useCallback(() => {
    setActivity(null);
  }, []);

  return {
    activity,
    startActivity,
    addStep,
    updateTitle,
    updateStep,
    completeActivity,
    failActivity,
    cancelActivity,
    resetActivity,
  };
}
