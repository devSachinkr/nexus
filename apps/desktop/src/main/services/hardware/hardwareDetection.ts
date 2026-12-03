import os from "node:os";
import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

export interface HardwareCpuInfo {
  model: string;
  architecture: string;
  logicalCores: number;
  physicalCores: number | null;
  currentSpeedMHz: number;
  usagePercent: number | null;
}

export interface HardwareMemoryInfo {
  totalBytes: number;
  availableBytes: number;
  usedBytes: number;
  usagePercent: number;
}

export interface HardwareGpuInfo {
  name: string;
  vendor: string | null;
  vramTotalBytes: number | null;
  vramFreeBytes: number | null;
  driverVersion: string | null;
  utilizationPercent: number | null;
  detectionSource: "nvidia-smi" | "windows-wmi";
}

export interface HardwareSystemInfo {
  platform: NodeJS.Platform;
  platformRelease: string;
  operatingSystem: string;
  systemArchitecture: string;
  cpu: HardwareCpuInfo;
  memory: HardwareMemoryInfo;
  gpus: HardwareGpuInfo[];
  detectedAt: string;
  warnings: string[];
}



let physicalCoreCountPromise: Promise<number | null> | null = null;
let previousCpuSample: { idle: number; total: number } | null = null;

function readCpuTimes(): { idle: number; total: number } {
  const cpuList = os.cpus();
  let idle = 0;
  let total = 0;

  for (const cpu of cpuList) {
    idle += cpu.times.idle;
    total += cpu.times.user + cpu.times.nice + cpu.times.sys + cpu.times.irq + cpu.times.idle;
  }

  return { idle, total };
}

function readCpuUsagePercent(): number | null {
  const current = readCpuTimes();
  const previous = previousCpuSample;
  previousCpuSample = current;

  if (!previous) return null;

  const totalDelta = current.total - previous.total;
  const idleDelta = current.idle - previous.idle;
  if (totalDelta <= 0) return null;

  const usage = ((totalDelta - idleDelta) / totalDelta) * 100;
  return Math.max(0, Math.min(100, Math.round(usage * 10) / 10));
}

async function detectPhysicalCoreCount(): Promise<number | null> {
  try {
    if (process.platform === "win32") {
      const script =
        "$cores = Get-CimInstance Win32_Processor | " +
        "Measure-Object -Property NumberOfCores -Sum; " +
        "[Console]::Write($cores.Sum)";
      const { stdout } = await execFileAsync(
        "powershell.exe",
        ["-NoProfile", "-NonInteractive", "-Command", script],
        { timeout: 5000, windowsHide: true, maxBuffer: 1024 * 1024 },
      );
      const count = Number(stdout.trim());
      return Number.isInteger(count) && count > 0 ? count : null;
    }

    if (process.platform === "darwin") {
      const { stdout } = await execFileAsync("sysctl", ["-n", "hw.physicalcpu"], {
        timeout: 3000,
        windowsHide: true,
      });
      const count = Number(stdout.trim());
      return Number.isInteger(count) && count > 0 ? count : null;
    }

    if (process.platform === "linux") {
      const { stdout } = await execFileAsync(
        "lscpu",
        ["-p=SOCKET,CORE"],
        { timeout: 3000, windowsHide: true },
      );
      const coreIds = new Set(
        stdout
          .split(/\r?\n/)
          .map((line) => line.trim())
          .filter((line) => line && !line.startsWith("#")),
      );
      return coreIds.size > 0 ? coreIds.size : null;
    }
  } catch {
    // Physical core count is optional; keep the rest of the report available.
  }

  return null;
}

function parseNvidiaSmiNumber(value: string): number | null {
  const parsed = Number(value.trim());
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

async function detectNvidiaGpus(): Promise<HardwareGpuInfo[]> {
  const { stdout } = await execFileAsync(
    "nvidia-smi",
    [
      "--query-gpu=name,memory.total,memory.free,driver_version,utilization.gpu",
      "--format=csv,noheader,nounits",
    ],
    {
      timeout: 4000,
      windowsHide: true,
      maxBuffer: 1024 * 1024,
    },
  );

  return stdout
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line): HardwareGpuInfo | null => {
      const columns = line.split(",").map((column) => column.trim());

      if (columns.length < 5 || !columns[0]) {
        return null;
      }

      const totalMiB = parseNvidiaSmiNumber(columns[1]);
      const freeMiB = parseNvidiaSmiNumber(columns[2]);
      const utilization = parseNvidiaSmiNumber(columns[4]);

      return {
        name: columns[0],
        vendor: "NVIDIA",
        vramTotalBytes:
          totalMiB === null ? null : Math.round(totalMiB * 1024 * 1024),
        vramFreeBytes:
          freeMiB === null ? null : Math.round(freeMiB * 1024 * 1024),
        driverVersion: columns[3] || null,
        utilizationPercent: utilization,
        detectionSource: "nvidia-smi",
      };
    })
    .filter((gpu): gpu is HardwareGpuInfo => gpu !== null);
}

async function detectWindowsGpus(): Promise<HardwareGpuInfo[]> {
  if (process.platform !== "win32") {
    return [];
  }

  const script =
    "Get-CimInstance Win32_VideoController | " +
    "Select-Object Name,AdapterRAM,DriverVersion | " +
    "ConvertTo-Json -Compress";

  const { stdout } = await execFileAsync(
    "powershell.exe",
    ["-NoProfile", "-NonInteractive", "-Command", script],
    {
      timeout: 5000,
      windowsHide: true,
      maxBuffer: 1024 * 1024,
    },
  );

  const parsed: unknown = JSON.parse(stdout.trim() || "[]");
  const rows = Array.isArray(parsed) ? parsed : [parsed];

  return rows
    .filter(
      (row): row is Record<string, unknown> =>
        typeof row === "object" && row !== null,
    )
    .flatMap((row): HardwareGpuInfo[] => {
      const name = typeof row.Name === "string" ? row.Name.trim() : "";

      if (!name) {
        return [];
      }

      const adapterRam =
        typeof row.AdapterRAM === "number" && row.AdapterRAM > 0
          ? row.AdapterRAM
          : null;

      return [
        {
          name,
          vendor: /nvidia/i.test(name)
            ? "NVIDIA"
            : /amd|radeon/i.test(name)
              ? "AMD"
              : /intel/i.test(name)
                ? "Intel"
                : null,
          // Win32_VideoController.AdapterRAM can be inaccurate or capped.
          // Treat it as a reported value, not authoritative dedicated VRAM.
          vramTotalBytes: adapterRam,
          vramFreeBytes: null,
          driverVersion:
            typeof row.DriverVersion === "string"
              ? row.DriverVersion
              : null,
          utilizationPercent: null,
          detectionSource: "windows-wmi",
        },
      ];
    });
}

async function detectGpus(
  warnings: string[],
): Promise<HardwareGpuInfo[]> {
  try {
    const nvidiaGpus = await detectNvidiaGpus();

    if (nvidiaGpus.length > 0) {
      return nvidiaGpus;
    }
  } catch {
    // NVIDIA tooling may be unavailable even when an NVIDIA GPU exists.
  }

  try {
    const systemGpus = await detectWindowsGpus();

    if (systemGpus.length > 0) {
      warnings.push(
        "GPU details came from Windows WMI. Adapter memory may be inaccurate and free VRAM is not available from this source.",
      );
      return systemGpus;
    }
  } catch {
    // Keep hardware detection useful even when GPU discovery is unavailable.
  }

  warnings.push(
    "No GPU information could be detected. This does not prove that the system has no GPU.",
  );

  return [];
}

export async function detectHardware(): Promise<HardwareSystemInfo> {
  const warnings: string[] = [];
  const cpus = os.cpus();
  const totalMemory = os.totalmem();
  const availableMemory = os.freemem();
  const usedMemory = Math.max(0, totalMemory - availableMemory);

  if (cpus.length === 0) {
    warnings.push("CPU information was not reported by the operating system.");
  }

  const [gpus, physicalCores] = await Promise.all([
    detectGpus(warnings),
    (physicalCoreCountPromise ??= detectPhysicalCoreCount()),
  ]);
  const cpuUsagePercent = readCpuUsagePercent();

  if (physicalCores === null) {
    warnings.push(
      "Physical CPU core count could not be determined on this system.",
    );
  }

  return {
    platform: process.platform,
    platformRelease: os.release(),
    operatingSystem: `${os.type()} ${os.release()}`,
    systemArchitecture: os.arch(),
    cpu: {
      model: cpus[0]?.model ?? "Unknown CPU",
      architecture: os.arch(),
      logicalCores: cpus.length,
      physicalCores,
      currentSpeedMHz: cpus[0]?.speed ?? 0,
      usagePercent: cpuUsagePercent,
    },
    memory: {
      totalBytes: totalMemory,
      availableBytes: availableMemory,
      usedBytes: usedMemory,
      usagePercent:
        totalMemory > 0
          ? Math.round((usedMemory / totalMemory) * 1000) / 10
          : 0,
    },
    gpus,
    detectedAt: new Date().toISOString(),
    warnings,
  };
}
