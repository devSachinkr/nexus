
import { UNIVERSAL_PROMPT } from "./universalPrompt";
import { WORKSPACE_PROMPTS } from "./workspacePrompts";

import {
  detectLanguage,
  resolveResponseLanguage,
} from "./languageDetector";

import {
  getModelCapabilities,
  getCapabilityInstructions,
} from "../capabilities/modelCapabilities";

import type {
  ComposedPrompt,
  PromptContext,
} from "./types";

function getLanguageInstructions(language: string): string {
  const instructions: Record<string, string> = {
    english: `
RESPONSE LANGUAGE: ENGLISH
Respond in natural English.
Use English script.
`,

    hindi: `
RESPONSE LANGUAGE: HINDI
Respond in natural Hindi using Devanagari script.
Do not unnecessarily switch to English.
`,

    hinglish: `
RESPONSE LANGUAGE: ROMAN HINGLISH
Respond in natural conversational Hinglish using Latin/Roman script.

IMPORTANT:
- Write Hindi words using English letters.
- Never convert the response into Devanagari.
- Preserve the user's casual conversational style.
- Technical terms can remain in English.
- Avoid unnatural translations and repetitive phrases.
`,

    other: `
RESPONSE LANGUAGE: MATCH USER
Preserve the user's language and writing script.
`,

    auto: `
RESPONSE LANGUAGE: AUTO
Use the most appropriate language for the user's request.
`,
  };

  return instructions[language] ?? instructions.auto;
}

export function composePrompt(
  context: PromptContext,
): ComposedPrompt {
  const detected = detectLanguage(context.userMessage);

  const language = resolveResponseLanguage(
    detected,
    context.conversationLanguage,
    context.explicitLanguageOverride,
  );

  const capabilities = getModelCapabilities({
    providerId: context.providerId ?? "ollama",
    modelId: context.modelName,
  });

  const workspacePrompt =
    WORKSPACE_PROMPTS[context.workspaceId];

  if (!workspacePrompt) {
    throw new Error(
      `Unknown workspace: ${context.workspaceId}`,
    );
  }

  const systemPrompt = [
    UNIVERSAL_PROMPT,
    workspacePrompt,
    getCapabilityInstructions(capabilities),
    getLanguageInstructions(language),
  ].join("\n\n---\n\n");

  return {
    systemPrompt,
    language: {
      ...detected,
      language,
    },
    capabilities,
  };
}
