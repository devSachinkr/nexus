
import { useState } from "react";

export type ActivityStepStatus =
  | "pending"
  | "running"
  | "completed"
  | "error"
  | "cancelled";

export interface ActivityStep {
  id: string;
  label: string;
  status: ActivityStepStatus;
  detail?: string;
}

export type ProcessStatus =
  | "running"
  | "completed"
  | "error"
  | "cancelled";

interface ProcessActivityProps {
  title: string;
  status: ProcessStatus;
  steps: ActivityStep[];
  onStop?: () => void;
  defaultExpanded?: boolean;
}

const STATUS_LABELS: Record<ActivityStepStatus, string> = {
  pending: "Pending",
  running: "Running",
  completed: "Complete",
  error: "Failed",
  cancelled: "Cancelled",
};

function ActivityStepItem({ step }: { step: ActivityStep }) {
  return (
    <div className={`activity-step activity-step--${step.status}`}>
      <div className="activity-step__indicator">
        {step.status === "completed" ? (
          <span aria-label="Completed">✓</span>
        ) : step.status === "error" ? (
          <span aria-label="Failed">!</span>
        ) : step.status === "cancelled" ? (
          <span aria-label="Cancelled">−</span>
        ) : step.status === "running" ? (
          <span className="activity-step__spinner" aria-label="Running" />
        ) : (
          <span className="activity-step__dot" />
        )}
      </div>

      <div className="activity-step__content">
        <div className="activity-step__heading">
          <span className="activity-step__label">{step.label}</span>
          <span className="activity-step__status">
            {STATUS_LABELS[step.status]}
          </span>
        </div>

        {step.detail && (
          <p className="activity-step__detail">{step.detail}</p>
        )}
      </div>
    </div>
  );
}

export default function ProcessActivity({
  title,
  status,
  steps,
  onStop,
  defaultExpanded = true,
}: ProcessActivityProps) {
  const [isExpanded, setIsExpanded] = useState(defaultExpanded);

  const completedCount = steps.filter(
    (step) => step.status === "completed",
  ).length;

  const isRunning = status === "running";

  return (
    <section
      className={`process-activity process-activity--${status}`}
      aria-label="Process activity"
    >
      <div className="process-activity__header">
        <button
          type="button"
          className="process-activity__toggle"
          onClick={() => setIsExpanded((previous) => !previous)}
          aria-expanded={isExpanded}
        >
          <span
            className={`process-activity__main-indicator ${
              isRunning ? "is-running" : ""
            }`}
          >
            {isRunning ? (
              <span className="activity-step__spinner" />
            ) : status === "completed" ? (
              "✓"
            ) : status === "error" ? (
              "!"
            ) : (
              "−"
            )}
          </span>

          <span className="process-activity__title">{title}</span>

          <span className="process-activity__chevron">
            {isExpanded ? "⌄" : "›"}
          </span>
        </button>

        {isRunning && onStop && (
          <button
            type="button"
            className="process-activity__stop"
            onClick={onStop}
          >
            Stop
          </button>
        )}
      </div>

      {isExpanded && (
        <div className="process-activity__body">
          {steps.length > 0 ? (
            <>
              <div className="process-activity__summary">
                {completedCount} of {steps.length} steps completed
              </div>

              <div className="process-activity__steps">
                {steps.map((step) => (
                  <ActivityStepItem key={step.id} step={step} />
                ))}
              </div>
            </>
          ) : (
            <p className="process-activity__empty">
              No activity details available.
            </p>
          )}
        </div>
      )}
    </section>
  );
}
