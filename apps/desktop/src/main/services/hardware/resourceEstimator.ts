import type { HardwareSystemInfo } from "./hardwareDetection";

export interface ResourceModelMetadata {
  sizeBytes?: number;
  parameterCount?: number;
  parameterSize?: string;
  quantization?: string;
  contextLength?: number;
  layerCount?: number;
  attentionHeads?: number;
  keyValueHeads?: number;
  embeddingLength?: number;
}

export interface ResourceModelInput {
  providerId: string;
  modelId: string;
  metadata?: ResourceModelMetadata;
  requestedContextLength?: number;
  kvCacheBytesPerElement?: 2 | 4 | 1;
}

export type ResourceCompatibility =
  | "comfortable"
  | "limited"
  | "insufficient"
  | "unknown";

export interface ResourceEstimate {
  providerId: string;
  modelId: string;
  generatedAt: string;
  compatibility: ResourceCompatibility;
  confidence: "high" | "medium" | "low";
  assumptions: string[];
  warnings: string[];
  model: {
    parameterCount: number | null;
    quantization: string | null;
    contextLength: number;
    weightMemoryBytes: number | null;
  };
  memory: {
    estimatedWeightsBytes: number | null;
    estimatedKvCacheBytes: number | null;
    estimatedRuntimeOverheadBytes: number;
    estimatedTotalBytes: number | null;
    availableSystemMemoryBytes: number;
    requiredSystemMemoryBytes: number | null;
    systemMemoryHeadroomBytes: number | null;
    availableVramBytes: number | null;
    requiredVramForFullOffloadBytes: number | null;
    estimatedGpuOffloadPercent: number | null;
  };
  recommendation: {
    mode: "gpu" | "hybrid" | "cpu" | "not-recommended" | "unknown";
    suggestedContextLength: number;
    message: string;
  };
}

const GIB = 1024 ** 3;
const MIB = 1024 ** 2;
const RUNTIME_OVERHEAD_BYTES = 512 * MIB;
const WEIGHT_RUNTIME_FACTOR = 1.12;


const QUANTIZATION_BITS: Record<string, number> = {
  Q2_K: 2.6,
  Q3_K_S: 3.4,
  Q3_K_M: 3.7,
  Q3_K_L: 4.0,
  Q4_0: 4.5,
  Q4_1: 5.0,
  Q4_K_S: 4.6,
  Q4_K_M: 4.8,
  Q5_0: 5.5,
  Q5_1: 6.0,
  Q5_K_S: 5.6,
  Q5_K_M: 5.7,
  Q6_K: 6.6,
  Q8_0: 8.5,
  F16: 16,
  FP16: 16,
  BF16: 16,
  F32: 32,
};

function finitePositive(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value > 0;
}

function getQuantizationBits(quantization?: string): number | null {
  if (!quantization) return null;
  const normalized = quantization.trim().toUpperCase();
  return QUANTIZATION_BITS[normalized] ?? null;
}

function estimateWeightBytes(
  metadata: ResourceModelMetadata,
): { bytes: number | null; confidence: "high" | "medium" | "low" } {
  const fileBytes = finitePositive(metadata.sizeBytes)
    ? metadata.sizeBytes
    : null;
  const parameterCount = finitePositive(metadata.parameterCount)
    ? metadata.parameterCount
    : null;
  const bits = getQuantizationBits(metadata.quantization);

  if (fileBytes !== null) {
    const parameterBytes =
      parameterCount !== null && bits !== null
        ? (parameterCount * bits) / 8
        : null;
    const baseline =
      parameterBytes === null
        ? fileBytes
        : Math.max(fileBytes, parameterBytes * 0.96);
    return {
      bytes: Math.ceil(baseline * WEIGHT_RUNTIME_FACTOR),
      confidence:
        parameterBytes !== null ? "high" : "medium",
    };
  }

  if (parameterCount !== null && bits !== null) {
    return {
      bytes: Math.ceil((parameterCount * bits / 8) * WEIGHT_RUNTIME_FACTOR),
      confidence: "medium",
    };
  }

  return { bytes: null, confidence: "low" };
}

function estimateKvCacheBytes(
  metadata: ResourceModelMetadata,
  contextLength: number,
  bytesPerElement: number,
): number | null {
  const layers = metadata.layerCount;
  const kvHeads = metadata.keyValueHeads;
  const embedding = metadata.embeddingLength;
  const attentionHeads = metadata.attentionHeads;

  if (
    !finitePositive(layers) ||
    !finitePositive(kvHeads) ||
    !finitePositive(embedding) ||
    !finitePositive(attentionHeads) ||
    embedding % attentionHeads !== 0
  ) {
    return null;
  }

  const headDimension = embedding / attentionHeads;
  // K and V tensors: 2 * layers * tokens * KV heads * head dimension.
  return Math.ceil(
    2 *
      layers *
      contextLength *
      kvHeads *
      headDimension *
      bytesPerElement,
  );
}

function clampPercent(value: number): number {
  return Math.max(0, Math.min(100, Math.round(value * 10) / 10));
}

export function estimateModelResources(
  model: ResourceModelInput,
  hardware: HardwareSystemInfo,
): ResourceEstimate {
  const metadata = model.metadata ?? {};
  const warnings: string[] = [];
  const assumptions: string[] = [];

  const modelContext = finitePositive(metadata.contextLength)
    ? Math.floor(metadata.contextLength)
    : 4096;
  const requestedContext = finitePositive(model.requestedContextLength)
    ? Math.floor(model.requestedContextLength)
    : Math.min(modelContext, 4096);
  const contextLength = Math.max(1, Math.min(requestedContext, modelContext));

  if (requestedContext > modelContext) {
    warnings.push(
      `Requested context was capped to the model's reported maximum of ${modelContext.toLocaleString()}.`,
    );
  }

  const weightEstimate = estimateWeightBytes(metadata);
  const kvCacheBytes = estimateKvCacheBytes(
    metadata,
    contextLength,
    model.kvCacheBytesPerElement ?? 2,
  );

  if (weightEstimate.bytes === null) {
    warnings.push(
      "Model weight memory could not be estimated: model file size or both parameter count and recognized quantization are required.",
    );
  }

  if (kvCacheBytes === null) {
    warnings.push(
      "KV-cache memory is unavailable because layer count, attention heads, KV heads or embedding length is missing.",
    );
  } else {
    assumptions.push(
      `KV cache assumes ${model.kvCacheBytesPerElement ?? 2}-byte elements and the requested context length.`,
    );
  }

  assumptions.push(
    "Weight estimate includes a 12% runtime allocation allowance; actual use varies by runtime, backend and allocator.",
  );
  assumptions.push(
    "A fixed 512 MiB runtime overhead is reserved for buffers and non-weight allocations; this is a planning allowance, not a measurement.",
  );

  const estimatedRuntimeOverheadBytes = RUNTIME_OVERHEAD_BYTES;
  const estimatedTotalBytes =
    weightEstimate.bytes === null
      ? null
      : weightEstimate.bytes +
        (kvCacheBytes ?? 0) +
        estimatedRuntimeOverheadBytes;

  const availableSystemMemoryBytes = hardware.memory.availableBytes;
  const requiredSystemMemoryBytes = estimatedTotalBytes;
  const systemMemoryHeadroomBytes =
    requiredSystemMemoryBytes === null
      ? null
      : availableSystemMemoryBytes - requiredSystemMemoryBytes;

  const gpuWithFreeMemory = hardware.gpus
    .filter(
      (gpu) =>
        finitePositive(gpu.vramTotalBytes) &&
        finitePositive(gpu.vramFreeBytes),
    )
    .sort((a, b) => (b.vramFreeBytes ?? 0) - (a.vramFreeBytes ?? 0))[0];

  const availableVramBytes = gpuWithFreeMemory?.vramFreeBytes ?? null;
  const requiredVramForFullOffloadBytes = estimatedTotalBytes;

  let estimatedGpuOffloadPercent: number | null = null;
  if (
    weightEstimate.bytes !== null &&
    availableVramBytes !== null
  ) {
    const nonWeightBytes =
      (kvCacheBytes ?? 0) + estimatedRuntimeOverheadBytes;
    const gpuBudgetForWeights = Math.max(0, availableVramBytes - nonWeightBytes);
    estimatedGpuOffloadPercent = clampPercent(
      (gpuBudgetForWeights / weightEstimate.bytes) * 100,
    );
    assumptions.push(
      "GPU offload percentage is a memory-capacity estimate, not an Ollama-reported layer-offload measurement.",
    );
  }

  let mode: ResourceEstimate["recommendation"]["mode"] = "unknown";
  let compatibility: ResourceCompatibility = "unknown";
  let message =
    "Insufficient model metadata to make a reliable resource recommendation.";

  if (estimatedTotalBytes !== null) {
    const systemCanFit =
      availableSystemMemoryBytes >= estimatedTotalBytes * 1.15;
    const systemIsTight =
      availableSystemMemoryBytes >= estimatedTotalBytes;

    if (!systemIsTight) {
      compatibility = "insufficient";
      mode = "not-recommended";
      message =
        "Estimated memory demand exceeds currently available system RAM. Close memory-heavy applications or use a smaller/less-quantized model.";
      warnings.push(
        "The estimated model memory exceeds currently available system RAM.",
      );
    } else if (availableVramBytes !== null) {
      if (
        requiredVramForFullOffloadBytes !== null &&
        availableVramBytes >= requiredVramForFullOffloadBytes * 1.1
      ) {
        compatibility = "comfortable";
        mode = "gpu";
        message =
          "Available VRAM appears sufficient for full GPU placement, subject to runtime and display-memory reservations.";
      } else if ((estimatedGpuOffloadPercent ?? 0) > 0) {
        compatibility = systemCanFit ? "limited" : "limited";
        mode = "hybrid";
        message =
          "A partial GPU placement may fit. The runtime can keep remaining layers in system memory, but performance may be lower.";
      } else {
        compatibility = "limited";
        mode = "cpu";
        message =
          "The model is estimated to fit in system RAM, but little or no VRAM is available for model weights. CPU execution may be slow.";
      }
    } else {
      compatibility = systemCanFit ? "comfortable" : "limited";
      mode = "cpu";
      message =
        "No reliable free-VRAM reading is available. System RAM appears sufficient for CPU execution, but GPU placement cannot be estimated.";
    }

    if (kvCacheBytes === null) {
      compatibility = compatibility === "comfortable" ? "limited" : compatibility;
      warnings.push(
        "Total memory excludes KV-cache memory because architecture metadata is incomplete.",
      );
    }
  }

  if (hardware.memory.usagePercent >= 90) {
    warnings.push(
      "System memory is already heavily utilized; available memory may change before model loading.",
    );
  }

  const hasWmiGpu = hardware.gpus.some(
    (gpu) => gpu.detectionSource === "windows-wmi",
  );
  const hasReliableFreeVram = hardware.gpus.some(
    (gpu) =>
      gpu.detectionSource === "nvidia-smi" &&
      finitePositive(gpu.vramTotalBytes) &&
      finitePositive(gpu.vramFreeBytes),
  );

  if (hasWmiGpu && !hasReliableFreeVram) {
    warnings.push(
      "GPU memory was detected through Windows WMI, but reliable free-VRAM telemetry is unavailable. GPU offload capacity cannot be estimated from this reading.",
    );
  }

  return {
    providerId: model.providerId,
    modelId: model.modelId,
    generatedAt: new Date().toISOString(),
    compatibility,
    confidence:
      weightEstimate.confidence === "high" && kvCacheBytes !== null
        ? "high"
        : weightEstimate.confidence === "low"
          ? "low"
          : "medium",
    assumptions,
    warnings,
    model: {
      parameterCount: finitePositive(metadata.parameterCount)
        ? metadata.parameterCount
        : null,
      quantization: metadata.quantization ?? null,
      contextLength,
      weightMemoryBytes: weightEstimate.bytes,
    },
    memory: {
      estimatedWeightsBytes: weightEstimate.bytes,
      estimatedKvCacheBytes: kvCacheBytes,
      estimatedRuntimeOverheadBytes,
      estimatedTotalBytes,
      availableSystemMemoryBytes,
      requiredSystemMemoryBytes,
      systemMemoryHeadroomBytes,
      availableVramBytes,
      requiredVramForFullOffloadBytes,
      estimatedGpuOffloadPercent,
    },
    recommendation: {
      mode,
      suggestedContextLength: contextLength,
      message,
    },
  };
}

export function formatResourceBytes(bytes: number | null): string {
  if (bytes === null || !Number.isFinite(bytes) || bytes < 0) {
    return "Unavailable";
  }

  if (bytes >= GIB) return `${(bytes / GIB).toFixed(2)} GiB`;
  if (bytes >= MIB) return `${(bytes / MIB).toFixed(0)} MiB`;
  return `${bytes.toLocaleString()} bytes`;
}
