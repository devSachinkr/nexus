import { useCallback, useEffect, useState } from "react";

type HardwareDashboardProps = {
  onClose?: () => void;
};

function formatBytes(bytes: number | null | undefined): string {
  if (bytes === null || bytes === undefined || !Number.isFinite(bytes)) {
    return "Unavailable";
  }

  const units = ["B", "KB", "MB", "GB", "TB"];
  let value = bytes;
  let unitIndex = 0;

  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024;
    unitIndex += 1;
  }

  return `${value.toFixed(unitIndex >= 3 ? 2 : 0)} ${units[unitIndex]}`;
}

function formatDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Unknown" : date.toLocaleString();
}

function Metric({
  label,
  value,
  detail,
}: {
  label: string;
  value: string;
  detail?: string;
}) {
  return (
    <div className="hardware-metric">
      <span className="hardware-muted">{label}</span>
      <strong>{value}</strong>
      {detail && <small className="hardware-muted">{detail}</small>}
    </div>
  );
}

export default function HardwareDashboard({
  onClose,
}: HardwareDashboardProps) {
  const [report, setReport] = useState<HardwareSystemInfo | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setIsLoading(true);
    setError(null);

    try {
      const result = await window.nexus.hardware.detect();
      setReport(result);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Hardware detection failed. Please try again.",
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const memoryUsedPercent = report?.memory.usagePercent ?? 0;

  return (
    <section className="hardware-dashboard">
      <style>{`
        .hardware-dashboard {
          width: min(1120px, 100%);
          margin: 0 auto;
          padding: 34px clamp(18px, 4vw, 48px) 42px;
          color: var(--text-primary, #f4f1fa);
          overflow-y: auto;
        }
        .hardware-dashboard * { box-sizing: border-box; }
        .hardware-dashboard-header {
          display: flex; justify-content: space-between; align-items: flex-start;
          gap: 18px; margin-bottom: 28px;
        }
        .hardware-eyebrow {
          margin: 0 0 8px; color: var(--accent-highlight, #22d3ee);
          font-size: 10px; font-weight: 800; letter-spacing: 1.8px;
        }
        .hardware-dashboard h1 {
          margin: 0; font-size: clamp(24px, 3vw, 32px); letter-spacing: -0.8px;
        }
        .hardware-description {
          margin: 9px 0 0; color: var(--text-secondary, #9994a5);
          font-size: 13px; line-height: 1.6;
        }
        .hardware-actions { display: flex; gap: 9px; flex-shrink: 0; }
        .hardware-button {
          border: 1px solid var(--border-color, #34313f); border-radius: 9px;
          padding: 9px 13px; background: var(--bg-secondary, #17161e);
          color: var(--text-primary, #f4f1fa); font: inherit; font-size: 12px;
          cursor: pointer;
        }
        .hardware-button.primary {
          border-color: var(--accent-primary, #8b5cf6);
          background: color-mix(in srgb, var(--accent-primary, #8b5cf6) 20%, transparent);
        }
        .hardware-button:disabled { opacity: .55; cursor: wait; }
        .hardware-status {
          display: flex; align-items: center; gap: 8px; margin-bottom: 18px;
          color: var(--text-secondary, #9994a5); font-size: 11px;
        }
        .hardware-status-dot {
          width: 7px; height: 7px; border-radius: 50%;
          background: #34d399; box-shadow: 0 0 9px #34d39980;
        }
        .hardware-grid {
          display: grid; grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 14px;
        }
        .hardware-card {
          min-width: 0; padding: 19px; border: 1px solid var(--border-color, #34313f);
          border-radius: 14px; background: var(--bg-secondary, #17161e);
        }
        .hardware-card.wide { grid-column: 1 / -1; }
        .hardware-card-heading {
          display: flex; justify-content: space-between; align-items: center;
          gap: 12px; margin-bottom: 17px;
        }
        .hardware-card-heading h2 { margin: 0; font-size: 14px; font-weight: 700; }
        .hardware-card-icon {
          display: grid; place-items: center; width: 34px; height: 34px;
          border-radius: 10px; color: var(--accent-highlight, #22d3ee);
          background: color-mix(in srgb, var(--accent-primary, #8b5cf6) 16%, transparent);
          font-size: 17px;
        }
        .hardware-device-name {
          margin: 0 0 16px; font-size: 15px; line-height: 1.45;
          overflow-wrap: anywhere;
        }
        .hardware-metrics {
          display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px;
        }
        .hardware-metric {
          display: flex; flex-direction: column; gap: 6px; min-width: 0;
          padding: 11px; border-radius: 9px;
          background: var(--bg-primary, #111117);
        }
        .hardware-metric strong { font-size: 14px; overflow-wrap: anywhere; }
        .hardware-metric small { font-size: 10px; }
        .hardware-muted { color: var(--text-secondary, #9994a5); font-size: 11px; }
        .hardware-progress {
          height: 7px; margin-top: 14px; overflow: hidden; border-radius: 20px;
          background: var(--border-color, #34313f);
        }
        .hardware-progress > span {
          display: block; height: 100%; border-radius: inherit;
          background: linear-gradient(90deg, var(--accent-primary, #8b5cf6), var(--accent-highlight, #22d3ee));
          transition: width 180ms ease;
        }
        .hardware-warning {
          padding: 11px 13px; margin-top: 9px; border: 1px solid #d9770645;
          border-radius: 9px; background: #d9770610; color: #fbbf24;
          font-size: 11px; line-height: 1.5;
        }
        .hardware-empty {
          padding: 28px; border: 1px dashed var(--border-color, #34313f);
          border-radius: 12px; color: var(--text-secondary, #9994a5);
          text-align: center; font-size: 12px; line-height: 1.6;
        }
        .hardware-footer {
          margin-top: 18px; color: var(--text-secondary, #9994a5);
          font-size: 10px; line-height: 1.6;
        }
        @media (max-width: 760px) {
          .hardware-grid { grid-template-columns: 1fr; }
          .hardware-card.wide { grid-column: auto; }
          .hardware-dashboard-header { flex-direction: column; }
        }
        @media (max-width: 440px) {
          .hardware-metrics { grid-template-columns: 1fr 1fr; }
          .hardware-actions { width: 100%; }
        }
      `}</style>

      <header className="hardware-dashboard-header">
        <div>
          <p className="hardware-eyebrow">NEXUS SYSTEM INTELLIGENCE</p>
          <h1>Hardware Overview</h1>
          <p className="hardware-description">
            Live inventory of the hardware available to your local AI runtime.
          </p>
        </div>
        <div className="hardware-actions">
          {onClose && (
            <button className="hardware-button" type="button" onClick={onClose}>
              Back
            </button>
          )}
          <button
            className="hardware-button primary"
            type="button"
            onClick={() => void refresh()}
            disabled={isLoading}
          >
            {isLoading ? "Detecting..." : "↻ Refresh"}
          </button>
        </div>
      </header>

      <div className="hardware-status">
        <span className="hardware-status-dot" />
        {isLoading
          ? "Reading system hardware..."
          : error
            ? "Detection failed"
            : "Hardware detection complete"}
        {report && !isLoading && (
          <span> · Last checked {formatDate(report.detectedAt)}</span>
        )}
      </div>

      {error ? (
        <div className="hardware-empty">
          <strong>Unable to read hardware information</strong>
          <p>{error}</p>
          <button
            className="hardware-button primary"
            type="button"
            onClick={() => void refresh()}
          >
            Try again
          </button>
        </div>
      ) : !report && isLoading ? (
        <div className="hardware-empty">Detecting CPU, memory and graphics devices…</div>
      ) : report ? (
        <div className="hardware-grid">
          <article className="hardware-card">
            <div className="hardware-card-heading">
              <h2>Processor</h2>
              <span className="hardware-card-icon">⌘</span>
            </div>
            <h3 className="hardware-device-name">{report.cpu.model}</h3>
            <div className="hardware-metrics">
              <Metric label="Physical cores" value={report.cpu.physicalCores === null ? "Unavailable" : String(report.cpu.physicalCores)} />
              <Metric label="Logical cores" value={String(report.cpu.logicalCores)} />
              <Metric label="Architecture" value={report.cpu.architecture} />
              <Metric label="Current speed" value={`${report.cpu.currentSpeedMHz.toLocaleString()} MHz`} />
            </div>
          </article>

          <article className="hardware-card">
            <div className="hardware-card-heading">
              <h2>System Memory</h2>
              <span className="hardware-card-icon">▤</span>
            </div>
            <h3 className="hardware-device-name">{formatBytes(report.memory.totalBytes)} total RAM</h3>
            <div className="hardware-metrics">
              <Metric label="Used" value={formatBytes(report.memory.usedBytes)} />
              <Metric label="Available" value={formatBytes(report.memory.availableBytes)} />
            </div>
            <div className="hardware-progress" aria-label={`RAM usage ${memoryUsedPercent}%`}>
              <span style={{ width: `${Math.max(0, Math.min(100, memoryUsedPercent))}%` }} />
            </div>
            <p className="hardware-muted">{memoryUsedPercent.toFixed(1)}% memory utilization</p>
          </article>

          {report.gpus.length > 0 ? (
            report.gpus.map((gpu, index) => {
              const vramUsed =
                gpu.vramTotalBytes !== null && gpu.vramFreeBytes !== null
                  ? gpu.vramTotalBytes - gpu.vramFreeBytes
                  : null;
              const vramPercent =
                vramUsed !== null && gpu.vramTotalBytes
                  ? (vramUsed / gpu.vramTotalBytes) * 100
                  : null;

              return (
                <article className="hardware-card" key={`${gpu.name}-${index}`}>
                  <div className="hardware-card-heading">
                    <h2>Graphics Processor {report.gpus.length > 1 ? index + 1 : ""}</h2>
                    <span className="hardware-card-icon">▧</span>
                  </div>
                  <h3 className="hardware-device-name">{gpu.name}</h3>
                  <div className="hardware-metrics">
                    <Metric label="Vendor" value={gpu.vendor ?? "Unavailable"} />
                    <Metric label="Driver" value={gpu.driverVersion ?? "Unavailable"} />
                    <Metric label="Total VRAM" value={formatBytes(gpu.vramTotalBytes)} />
                    <Metric label="Free VRAM" value={formatBytes(gpu.vramFreeBytes)} />
                    <Metric label="GPU utilization" value={gpu.utilizationPercent === null ? "Unavailable" : `${gpu.utilizationPercent}%`} />
                    <Metric label="Detection source" value={gpu.detectionSource} />
                  </div>
                  {vramPercent !== null && (
                    <>
                      <div className="hardware-progress" aria-label={`VRAM usage ${vramPercent}%`}>
                        <span style={{ width: `${Math.max(0, Math.min(100, vramPercent))}%` }} />
                      </div>
                      <p className="hardware-muted">
                        {formatBytes(vramUsed)} used · {vramPercent.toFixed(1)}% VRAM utilization
                      </p>
                    </>
                  )}
                </article>
              );
            })
          ) : (
            <article className="hardware-card">
              <div className="hardware-card-heading">
                <h2>Graphics Processor</h2>
                <span className="hardware-card-icon">▧</span>
              </div>
              <div className="hardware-empty">
                No supported GPU information was returned by the current detection methods.
              </div>
            </article>
          )}

          <article className="hardware-card wide">
            <div className="hardware-card-heading">
              <h2>System Information</h2>
              <span className="hardware-card-icon">◎</span>
            </div>
            <div className="hardware-metrics">
              <Metric label="Operating system" value={report.operatingSystem} />
              <Metric label="Platform" value={`${report.platform} · ${report.platformRelease}`} />
              <Metric label="System architecture" value={report.systemArchitecture} />
              <Metric label="Detection timestamp" value={formatDate(report.detectedAt)} />
            </div>
            {report.warnings.length > 0 && (
              <div aria-live="polite">
                {report.warnings.map((warning, index) => (
                  <div className="hardware-warning" key={`${warning}-${index}`}>
                    {warning}
                  </div>
                ))}
              </div>
            )}
          </article>
        </div>
      ) : null}

      <p className="hardware-footer">
        Hardware values are reported by the operating system and available device utilities.
        They may change while applications are running. Compatibility estimates and benchmarks
        will be added in later M13 stages.
      </p>
    </section>
  );
}
