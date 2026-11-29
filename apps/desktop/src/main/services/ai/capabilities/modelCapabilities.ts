
import type { ModelCapabilities } from "../prompts/types";
import type {
  ModelCapabilitySet,
  ModelReference,
} from "../../../providers/core/types";

const DEFAULT_CAPABILITIES: ModelCapabilities = {
  text: true,
  vision: false,
  toolCalling: false,
  structuredOutput: false,
  streaming: false,
  verified: false,
};

const capabilityRegistry = new Map<string, ModelCapabilities>();

function getRegistryKey(reference: ModelReference): string {
  return `${reference.providerId}:${reference.modelId}`;
}

function cloneCapabilities(
  capabilities: ModelCapabilities,
): ModelCapabilities {
  return { ...capabilities };
}

function mapCapability(
  value: ModelCapabilitySet[keyof ModelCapabilitySet],
): boolean {
  return value === "supported";
}

export function registerModelCapabilities(
  reference: ModelReference,
  capabilities: ModelCapabilities,
): void {
  capabilityRegistry.set(
    getRegistryKey(reference),
    cloneCapabilities(capabilities),
  );
}

export function registerProviderCapabilities(
  reference: ModelReference,
  capabilities: ModelCapabilitySet,
  verified = false,
): void {
  const mappedCapabilities: ModelCapabilities = {
    text: capabilities.text === undefined
      ? DEFAULT_CAPABILITIES.text
      : mapCapability(capabilities.text),

    vision: mapCapability(capabilities.vision ?? "unknown"),
    toolCalling: mapCapability(capabilities.toolCalling ?? "unknown"),
    structuredOutput: mapCapability(
      capabilities.structuredOutput ?? "unknown",
    ),
    streaming: mapCapability(capabilities.streaming ?? "unknown"),
    verified,
  };

  registerModelCapabilities(reference, mappedCapabilities);
}

export function getModelCapabilities(
  reference: ModelReference,
): ModelCapabilities {
  const capabilities = capabilityRegistry.get(
    getRegistryKey(reference),
  );

  return capabilities
    ? cloneCapabilities(capabilities)
    : cloneCapabilities(DEFAULT_CAPABILITIES);
}


export function getCapabilityInstructions(
  capabilities: ModelCapabilities,
): string {
  const instructions: string[] = [
    "MODEL CAPABILITY CONSTRAINTS:",
    "- Only use capabilities explicitly available to you.",
  ];

  if (!capabilities.vision) {
    instructions.push(
      "- You do not have verified image understanding capability.",
      "- Do not claim to have inspected an image unless image content was actually provided and supported.",
    );
  }

  if (!capabilities.toolCalling) {
    instructions.push(
      "- You cannot independently invoke external tools.",
      "- Do not pretend to execute tools or perform external actions.",
    );
  }

  if (!capabilities.structuredOutput) {
    instructions.push(
      "- Do not assume native structured-output enforcement is available.",
      "- Follow requested output formats as accurately as possible.",
    );
  }

  if (!capabilities.streaming) {
    instructions.push(
      "- Do not assume streaming is supported by the model.",
    );
  }

  if (!capabilities.verified) {
    instructions.push(
      "- This model's full capability profile has not been verified.",
      "- Do not make unsupported capability claims.",
    );
  }

  return instructions.join("\n");
}



