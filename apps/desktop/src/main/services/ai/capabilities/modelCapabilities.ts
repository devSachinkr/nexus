
import type { ModelCapabilities } from "../prompts/types";

const DEFAULT_CAPABILITIES: ModelCapabilities = {
  text: true,
  vision: false,
  toolCalling: false,
  structuredOutput: false,
  streaming: false,
  verified: false,
};

const capabilityRegistry = new Map<string, ModelCapabilities>();

export function registerModelCapabilities(
  modelName: string,
  capabilities: ModelCapabilities,
): void {
  capabilityRegistry.set(modelName, { ...capabilities });
}

export function getModelCapabilities(
  modelName: string,
): ModelCapabilities {
  const capabilities = capabilityRegistry.get(modelName);

  return capabilities
    ? { ...capabilities }
    : { ...DEFAULT_CAPABILITIES };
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
