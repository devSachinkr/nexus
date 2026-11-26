
export type WorkspaceId =
  | "general-ai"
  | "app-builder"
  | "design-studio"
  | "presentations";

export interface WorkspaceConfig {
  id: WorkspaceId;
  name: string;
  icon: string;
  description: string;
  eyebrow: string;
  title: string;
  subtitle: string;
  contextTitle: string;
}

export const workspaces: WorkspaceConfig[] = [
  {
    id: "general-ai",
    name: "General AI",
    icon: "✳",
    description: "Chat, research and explore ideas with AI.",
    eyebrow: "YOUR LOCAL AI DEVELOPMENT ENVIRONMENT",
    title: "What will you create today?",
    subtitle:
      "Build applications, explore ideas, design interfaces and bring your imagination to life with NEXUS.",
    contextTitle: "AI Context",
  },
  {
    id: "app-builder",
    name: "App Builder",
    icon: "⌘",
    description: "Build and manage software projects.",
    eyebrow: "AI-POWERED DEVELOPMENT ENVIRONMENT",
    title: "Build something extraordinary.",
    subtitle:
      "Plan, develop, debug and improve applications with an intelligent development workspace.",
    contextTitle: "Development Context",
  },
  {
    id: "design-studio",
    name: "Design Studio",
    icon: "◇",
    description: "Design interfaces and experiences.",
    eyebrow: "YOUR CREATIVE DESIGN ENVIRONMENT",
    title: "Bring your ideas to life.",
    subtitle:
      "Explore user journeys, create wireframes and design beautiful interfaces.",
    contextTitle: "Design Context",
  },
  {
    id: "presentations",
    name: "Presentations",
    icon: "▤",
    description: "Create and organize presentations.",
    eyebrow: "YOUR PRESENTATION WORKSPACE",
    title: "Make your ideas memorable.",
    subtitle:
      "Transform your ideas into structured, engaging presentations.",
    contextTitle: "Presentation Context",
  },
];
