import { useCallback, useEffect, useMemo, useRef, useState } from "react";

type HardwareDashboardProps = { onClose?: () => void };

type HistoryPoint = {
  time: number;
  cpu: number | null;
  memory: number;
  gpu: number | null;
};

const POLL_INTERVAL_MS = 2500;
const MAX_HISTORY = 48;

function clamp(value: number): number {
  return Math.max(0, Math.min(100, value));
}

function formatBytes(bytes: number | null | undefined): string {
  if (bytes == null || !Number.isFinite(bytes)) return "Unavailable";
  const units = ["B", "KB", "MB", "GB", "TB"];
  let value = bytes;
  let index = 0;
  while (value >= 1024 && index < units.length - 1) {
    value /= 1024;
    index += 1;
  }
  return `${value.toFixed(index >= 3 ? 2 : 0)} ${units[index]}`;
}

function Gauge({
  label,
  value,
  detail,
  color = "var(--hw-accent)",
}: {
  label: string;
  value: number | null;
  detail?: string;
  color?: string;
}) {
  const normalized = value == null ? 0 : clamp(value);
  const radius = 43;
  const circumference = 2 * Math.PI * radius;
  const dash = (normalized / 100) * circumference;

  return (
    <div className="hw-gauge">
      <svg viewBox="0 0 112 112" role="img" aria-label={`${label}: ${value == null ? "unavailable" : `${normalized}%`}`}>
        <circle className="hw-gauge-track" cx="56" cy="56" r={radius} />
        {value != null && (
          <circle
            className="hw-gauge-value"
            cx="56"
            cy="56"
            r={radius}
            stroke={color}
            strokeDasharray={`${dash} ${circumference - dash}`}
          />
        )}
        <text x="56" y="53" textAnchor="middle" className="hw-gauge-number">
          {value == null ? "—" : `${Math.round(normalized)}%`}
        </text>
        <text x="56" y="69" textAnchor="middle" className="hw-gauge-caption">
          LOAD
        </text>
      </svg>
      <div className="hw-gauge-label">{label}</div>
      {detail && <div className="hw-gauge-detail">{detail}</div>}
    </div>
  );
}

function HistoryChart({
  title,
  points,
  series,
  color,
  subtitle,
}: {
  title: string;
  points: number[];
  series: string;
  color: string;
  subtitle: string;
}) {
  const width = 520;
  const height = 132;
  const left = 8;
  const right = width - 8;
  const top = 10;
  const bottom = height - 12;
  const coordinates = points.map((value, index) => {
    const x = points.length <= 1
      ? right
      : left + (index / (points.length - 1)) * (right - left);
    const y = bottom - (clamp(value) / 100) * (bottom - top);
    return `${x},${y}`;
  }).join(" ");

  return (
    <article className="hw-card hw-chart-card">
      <div className="hw-card-head">
        <div>
          <h3>{title}</h3>
          <p>{subtitle}</p>
        </div>
        <span className="hw-legend"><i style={{ background: color }} />{series}</span>
      </div>
      <svg className="hw-chart" viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" role="img" aria-label={`${title} history chart`}>
        {[0, 25, 50, 75, 100].map((tick) => {
          const y = bottom - (tick / 100) * (bottom - top);
          return <line key={tick} x1={left} x2={right} y1={y} y2={y} className="hw-gridline" />;
        })}
        {points.length > 1 && (
          <>
            <polyline points={coordinates} fill="none" stroke={color} strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
            <circle
              cx={right}
              cy={bottom - (clamp(points[points.length - 1]) / 100) * (bottom - top)}
              r="4"
              fill={color}
            />
          </>
        )}
      </svg>
      <div className="hw-chart-axis"><span>Oldest</span><span>Live · {points.length} samples</span></div>
    </article>
  );
}

function Stat({
  label,
  value,
  note,
}: {
  label: string;
  value: string;
  note?: string;
}) {
  return (
    <div className="hw-stat">
      <span>{label}</span>
      <strong>{value}</strong>
      {note && <small>{note}</small>}
    </div>
  );
}

export default function HardwareDashboard({ onClose }: HardwareDashboardProps) {
  const [report, setReport] = useState<HardwareSystemInfo | null>(null);
  const [history, setHistory] = useState<HistoryPoint[]>([]);
  const [isInitialLoading, setIsInitialLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const inFlight = useRef(false);

  const refresh = useCallback(async (manual = false) => {
    if (inFlight.current) return;
    inFlight.current = true;
    if (manual) setIsRefreshing(true);
    setError(null);

    try {
      const next = await window.nexus.hardware.detect();
      setReport(next);
      setLastUpdated(new Date());
      const point: HistoryPoint = {
        time: Date.now(),
        cpu: next.cpu.usagePercent,
        memory: next.memory.usagePercent,
        gpu: next.gpus[0]?.utilizationPercent ?? null,
      };
      setHistory((current) => [...current, point].slice(-MAX_HISTORY));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Hardware telemetry request failed.");
    } finally {
      inFlight.current = false;
      setIsInitialLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, POLL_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [refresh]);

  const gpu = report?.gpus[0];
  const memoryPercent = report?.memory.usagePercent ?? null;
  const vramUsed = gpu?.vramTotalBytes != null && gpu.vramFreeBytes != null
    ? Math.max(0, gpu.vramTotalBytes - gpu.vramFreeBytes)
    : null;
  const vramPercent = vramUsed != null && gpu?.vramTotalBytes
    ? (vramUsed / gpu.vramTotalBytes) * 100
    : null;

  const cpuHistory = useMemo(
    () => history.flatMap((point) => point.cpu == null ? [] : [point.cpu]),
    [history],
  );
  const memoryHistory = useMemo(() => history.map((point) => point.memory), [history]);
  const gpuHistory = useMemo(
    () => history.flatMap((point) => point.gpu == null ? [] : [point.gpu]),
    [history],
  );

  return (
    <section className="hardware-dashboard">
      <style>{`
        .hardware-dashboard {
          --hw-accent: var(--accent-primary, #e91e63);
          --hw-cyan: var(--accent-highlight, #22d3ee);
          --hw-panel: var(--bg-secondary, #17161e);
          --hw-surface: var(--bg-primary, #111117);
          --hw-border: var(--border-color, #34313f);
          width: min(1240px, 100%); margin: 0 auto; padding: 30px clamp(16px, 3vw, 36px) 42px;
          color: var(--text-primary, #f4f1fa); overflow-y: auto;
        }
        .hardware-dashboard * { box-sizing: border-box; }
        .hw-header { display:flex; justify-content:space-between; align-items:flex-start; gap:18px; margin-bottom:20px; }
        .hw-eyebrow { margin:0 0 7px; color:var(--hw-cyan); font-size:10px; font-weight:800; letter-spacing:1.8px; }
        .hw-header h1 { margin:0; font-size:clamp(24px,3vw,32px); letter-spacing:-.8px; }
        .hw-subtitle { margin:8px 0 0; color:var(--text-secondary,#9994a5); font-size:12px; }
        .hw-actions { display:flex; gap:8px; flex-shrink:0; }
        .hw-button { border:1px solid var(--hw-border); border-radius:9px; padding:9px 13px; background:var(--hw-panel); color:inherit; font:inherit; font-size:12px; cursor:pointer; }
        .hw-button.primary { border-color:var(--hw-accent); background:color-mix(in srgb,var(--hw-accent) 18%,transparent); }
        .hw-button:disabled { opacity:.6; cursor:wait; }
        .hw-live-row { display:flex; align-items:center; flex-wrap:wrap; gap:9px; margin:0 0 17px; color:var(--text-secondary,#9994a5); font-size:11px; }
        .hw-live-dot { width:7px; height:7px; border-radius:50%; background:#34d399; box-shadow:0 0 10px #34d39990; }
        .hw-live-dot.error { background:#f87171; box-shadow:0 0 10px #f8717190; }
        .hw-live-pill { border:1px solid #34d39950; border-radius:20px; padding:3px 8px; color:#34d399; font-size:9px; font-weight:800; letter-spacing:1px; }
        .hw-grid { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:14px; }
        .hw-card { min-width:0; padding:18px; border:1px solid var(--hw-border); border-radius:15px; background:var(--hw-panel); }
        .hw-card-head { display:flex; align-items:flex-start; justify-content:space-between; gap:12px; margin-bottom:15px; }
        .hw-card h3 { margin:0; font-size:14px; font-weight:750; }
        .hw-card-head p { margin:5px 0 0; color:var(--text-secondary,#9994a5); font-size:10px; }
        .hw-card-icon { display:grid; place-items:center; width:34px; height:34px; flex:0 0 auto; border-radius:10px; color:var(--hw-cyan); background:color-mix(in srgb,var(--hw-accent) 16%,transparent); }
        .hw-device-name { margin:0 0 14px; font-size:14px; line-height:1.45; overflow-wrap:anywhere; }
        .hw-gauges { display:flex; justify-content:space-around; align-items:flex-start; flex-wrap:wrap; gap:12px; margin:2px 0 16px; }
        .hw-gauge { display:flex; flex-direction:column; align-items:center; min-width:105px; }
        .hw-gauge svg { width:112px; height:112px; overflow:visible; transform:rotate(-90deg); }
        .hw-gauge-track,.hw-gauge-value { fill:none; stroke-width:9; }
        .hw-gauge-track { stroke:var(--hw-border); }
        .hw-gauge-value { stroke-linecap:round; transition:stroke-dasharray .35s ease; }
        .hw-gauge-number { fill:var(--text-primary,#f4f1fa); font-size:19px; font-weight:800; transform:rotate(90deg); transform-origin:56px 56px; }
        .hw-gauge-caption { fill:var(--text-secondary,#9994a5); font-size:7px; letter-spacing:1.4px; transform:rotate(90deg); transform-origin:56px 56px; }
        .hw-gauge-label { margin-top:2px; font-size:11px; font-weight:700; }
        .hw-gauge-detail { margin-top:4px; color:var(--text-secondary,#9994a5); font-size:9px; }
        .hw-stats { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:9px; }
        .hw-stat { display:flex; flex-direction:column; gap:5px; min-width:0; padding:10px; border-radius:9px; background:var(--hw-surface); }
        .hw-stat span { color:var(--text-secondary,#9994a5); font-size:10px; }
        .hw-stat strong { font-size:13px; overflow-wrap:anywhere; }
        .hw-stat small { color:var(--text-secondary,#9994a5); font-size:9px; }
        .hw-chart-card { min-height:190px; }
        .hw-chart { display:block; width:100%; height:112px; overflow:visible; }
        .hw-gridline { stroke:var(--hw-border); stroke-width:1; stroke-dasharray:3 5; }
        .hw-legend { display:flex; align-items:center; gap:6px; color:var(--text-secondary,#9994a5); font-size:10px; }
        .hw-legend i { display:block; width:7px; height:7px; border-radius:50%; }
        .hw-chart-axis { display:flex; justify-content:space-between; color:var(--text-secondary,#9994a5); font-size:9px; }
        .hw-wide { grid-column:1/-1; }
        .hw-warning { padding:10px 12px; margin-top:8px; border:1px solid #d9770645; border-radius:9px; background:#d9770610; color:#fbbf24; font-size:10px; line-height:1.5; }
        .hw-empty { padding:24px; border:1px dashed var(--hw-border); border-radius:12px; color:var(--text-secondary,#9994a5); text-align:center; font-size:12px; }
        .hw-footnote { margin:16px 0 0; color:var(--text-secondary,#9994a5); font-size:9px; line-height:1.6; }
        @media(max-width:760px) { .hw-grid { grid-template-columns:1fr; } .hw-wide { grid-column:auto; } .hw-header { flex-direction:column; } .hw-actions { width:100%; } }
      `}</style>

      <header className="hw-header">
        <div>
          <p className="hw-eyebrow">NEXUS SYSTEM INTELLIGENCE</p>
          <h1>Hardware Performance</h1>
          <p className="hw-subtitle">Live system telemetry · refreshes automatically every 2.5 seconds</p>
        </div>
        <div className="hw-actions">
          {onClose && <button className="hw-button" onClick={onClose} type="button">Back</button>}
          <button className="hw-button primary" onClick={() => void refresh(true)} disabled={isRefreshing} type="button">
            {isRefreshing ? "Sampling..." : "↻ Refresh now"}
          </button>
        </div>
      </header>

      <div className="hw-live-row">
        <span className={`hw-live-dot${error ? " error" : ""}`} />
        <span>{error ? "Telemetry request failed; showing last successful sample" : "Live telemetry connected"}</span>
        <span className="hw-live-pill">LIVE</span>
        {lastUpdated && <span>Last sample: {lastUpdated.toLocaleTimeString()}</span>}
      </div>

      {error && <div className="hw-warning">{error}</div>}
      {isInitialLoading && !report ? (
        <div className="hw-empty">Collecting hardware telemetry…</div>
      ) : report ? (
        <>
          <div className="hw-grid">
            <article className="hw-card">
              <div className="hw-card-head">
                <div><h3>Processor</h3><p>{report.cpu.model}</p></div>
                <span className="hw-card-icon">⌘</span>
              </div>
              <div className="hw-gauges">
                <Gauge label="CPU load" value={report.cpu.usagePercent} detail="Total processor activity" />
              </div>
              <div className="hw-stats">
                <Stat label="Physical cores" value={report.cpu.physicalCores == null ? "Unavailable" : String(report.cpu.physicalCores)} />
                <Stat label="Logical cores" value={String(report.cpu.logicalCores)} />
                <Stat label="Architecture" value={report.cpu.architecture} />
                <Stat label="Reported clock" value={`${report.cpu.currentSpeedMHz.toLocaleString()} MHz`} />
              </div>
            </article>

            <article className="hw-card">
              <div className="hw-card-head">
                <div><h3>System Memory</h3><p>{formatBytes(report.memory.totalBytes)} total RAM</p></div>
                <span className="hw-card-icon">▤</span>
              </div>
              <div className="hw-gauges">
                <Gauge label="RAM usage" value={memoryPercent} detail={`${formatBytes(report.memory.usedBytes)} used`} color="var(--hw-cyan)" />
              </div>
              <div className="hw-stats">
                <Stat label="Used memory" value={formatBytes(report.memory.usedBytes)} />
                <Stat label="Available" value={formatBytes(report.memory.availableBytes)} />
              </div>
            </article>

            {gpu ? (
              <article className="hw-card">
                <div className="hw-card-head">
                  <div><h3>Graphics Processor</h3><p>{gpu.name}</p></div>
                  <span className="hw-card-icon">▧</span>
                </div>
                <div className="hw-gauges">
                  <Gauge label="GPU load" value={gpu.utilizationPercent} detail="Graphics engine activity" />
                  <Gauge label="VRAM usage" value={vramPercent} detail={`${formatBytes(vramUsed)} used`} color="var(--hw-cyan)" />
                </div>
                <div className="hw-stats">
                  <Stat label="Total VRAM" value={formatBytes(gpu.vramTotalBytes)} />
                  <Stat label="Free VRAM" value={formatBytes(gpu.vramFreeBytes)} />
                  <Stat label="Driver" value={gpu.driverVersion ?? "Unavailable"} />
                  <Stat label="Detection source" value={gpu.detectionSource} />
                </div>
              </article>
            ) : (
              <article className="hw-card"><div className="hw-empty">No supported GPU telemetry is currently available.</div></article>
            )}

            <HistoryChart title="CPU activity" subtitle="Processor utilization over recent samples" points={cpuHistory} series="CPU" color="#e94e86" />
            <HistoryChart title="Memory pressure" subtitle="System RAM usage over recent samples" points={memoryHistory} series="RAM" color="#28c8d8" />
            {gpuHistory.length > 0 && (
              <HistoryChart title="GPU activity" subtitle="Graphics utilization over recent samples" points={gpuHistory} series="GPU" color="#9b83ff" />
            )}

            <article className="hw-card hw-wide">
              <div className="hw-card-head"><div><h3>System details</h3><p>Detected device and operating-system information</p></div></div>
              <div className="hw-stats">
                <Stat label="Operating system" value={report.operatingSystem} />
                <Stat label="Platform" value={`${report.platform} · ${report.platformRelease}`} />
                <Stat label="System architecture" value={report.systemArchitecture} />
                <Stat label="GPU vendor" value={gpu?.vendor ?? "Unavailable"} />
              </div>
              {report.warnings.map((warning, index) => <div className="hw-warning" key={`${warning}-${index}`}>{warning}</div>)}
            </article>
          </div>
          <p className="hw-footnote">
            Telemetry is sampled from operating-system CPU and memory counters and available GPU utilities.
            CPU usage is unavailable for the first sample while the baseline is established. Temperature,
            fan speed and power draw are not displayed unless a supported sensor source reports them.
          </p>
        </>
      ) : null}
    </section>
  );
}
