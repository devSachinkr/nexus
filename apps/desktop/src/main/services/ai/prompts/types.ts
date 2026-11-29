
export type WorkspaceId =
  | "general-ai"
  | "app-builder"
  | "design-studio"
  | "presentations";

export type ResponseLanguage =
  | "english"
  | "hindi"
  | "hinglish"
  | "other"
  | "auto";

export type TextScript =
  | "latin"
  | "devanagari"
  | "mixed"
  | "other";

export interface LanguageDetection {
  language: ResponseLanguage;
  script: TextScript;
  confidence: number;
  reason: string;
}

export interface ModelCapabilities {
  text: boolean;
  vision: boolean;
  toolCalling: boolean;
  structuredOutput: boolean;
  streaming: boolean;
  contextWindow?: number;
  maxOutputTokens?: number;
  verified: boolean;
}

export interface PromptContext {
  workspaceId: WorkspaceId;
  modelName: string;
  providerId?: string;
  userMessage: string;
  conversationLanguage?: ResponseLanguage;
  explicitLanguageOverride?: ResponseLanguage;
}
export interface ComposedPrompt {
  systemPrompt: string;
  language: LanguageDetection;
  capabilities: ModelCapabilities;
}
