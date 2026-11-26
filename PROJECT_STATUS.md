# NEXUS — Project Status

## Project Overview

**Name:** NEXUS  
**Description:** Local-First AI Development Platform  
**Version:** 0.1.0  
**Repository:** Local Git repository  
**Primary OS:** Windows 11  
**Development approach:** Step-by-step, milestone-based development

## Product Vision

Build a local-first, model-agnostic AI development platform that can:
- Run local AI models through pluggable providers.
- Help users build full-stack applications.
- Open and modify existing coding projects.
- Generate and visually edit UI/UX designs.
- Create presentations.
- Coordinate specialist AI models through multi-agent workflows.
- Protect user files, credentials, terminal commands, and network access through explicit permissions.

## Architecture Decisions

- Monorepo managed with pnpm workspaces.
- Electron desktop application as the primary product.
- React + Vite for the desktop renderer.
- Next.js for the future web application.
- Shared packages for reusable configuration and business logic.
- Start with a modular monolith; do not introduce microservices prematurely.
- Ollama is the initial local AI runtime.
- Model providers must use an adapter architecture.
- Local-first inference is the default.
- Models are installed separately, not bundled into the application installer.
- Windows is the first release target; macOS and Linux are future targets.
- Security uses default-deny permissions, scoped access, secret protection, and audit logging.

## Hardware Target

- CPU: Intel Core i7-14700HX
- GPU: NVIDIA RTX 4050 Laptop GPU, 6GB VRAM
- RAM: 16GB
- OS: Windows 11

Model loading and routing must account for limited VRAM and system memory.

## Development Environment

| Tool | Version |
|---|---|
| Node.js | 24.3.0 |
| npm | 11.4.2 |
| pnpm | 12.23.0 |
| Git | 2.50.0.windows.1 |

**Project directory:** `C:\Users\sachi\Desktop\nexus`

## Roadmap

### Project 01 — Foundation & Desktop Shell
- [x] M01 — Environment setup
- [ ] M02 — Monorepo architecture
- [ ] M03 — Electron desktop shell
- [ ] M04 — Main UI layout
- [ ] M05 — Dynamic workspace selector
- [ ] M06 — Session management
- [ ] M07 — Theme and settings

### Project 02 — Local AI & Universal Model Hub
- [ ] M08 — Ollama integration
- [ ] M09 — Chat engine and streaming
- [ ] M10 — Provider adapter system
- [ ] M11 — Model Hub UI
- [ ] M12 — Model installation, download, removal and switching
- [ ] M13 — Hardware compatibility
- [ ] M14 — Vision integration
- [ ] M15 — Model routing

### Project 03 — Security & Permission Engine
- [ ] M16 — Permission manager
- [ ] M17 — Filesystem sandbox
- [ ] M18 — Secret protection
- [ ] M19 — Terminal security
- [ ] M20 — Network security
- [ ] M21 — Browser permissions
- [ ] M22 — Audit logs
- [ ] M23 — Approval interface

### Project 04 — Project Intelligence & Coding Agent
- [ ] M24 — Folder picker
- [ ] M25 — Project scanner
- [ ] M26 — Context engine
- [ ] M27 — File operations
- [ ] M28 — Diff viewer
- [ ] M29 — Terminal agent
- [ ] M30 — Debugging agent
- [ ] M31 — Agent workflow

### Project 05 — AI Design Studio
- [ ] M32 — Design canvas
- [ ] M33 — Layers and components
- [ ] M34 — Properties panel
- [ ] M35 — Sitemap generator
- [ ] M36 — User journey generator
- [ ] M37 — Wireframe generator
- [ ] M38 — AI UI generator
- [ ] M39 — Design system
- [ ] M40 — Design-to-code
- [ ] M41 — Visual AI editing

### Project 06 — Multi-LLM Orchestration
- [ ] M42 — Orchestrator engine
- [ ] M43 — Agent registry
- [ ] M44 — Model capability registry
- [ ] M45 — Task routing
- [ ] M46 — Structured handoffs
- [ ] M47 — Parallel execution
- [ ] M48 — Model benchmarking
- [ ] M49 — Workflow recovery

### Project 07 — Additional Product Builders
- [ ] M50 — Presentation builder
- [ ] M51 — Slide visual editor
- [ ] M52 — Asset generation
- [ ] M53 — Advanced full-stack builder
- [ ] M54 — Live preview
- [ ] M55 — Testing agent
- [ ] M56 — UI validation

### Project 08 — Git, GitHub & Public Release
- [ ] M57 — Git integration
- [ ] M58 — Commit assistant
- [ ] M59 — Secret scanning
- [ ] M60 — GitHub integration
- [ ] M61 — Release management
- [ ] M62 — Public website
- [ ] M63 — Documentation
- [ ] M64 — Testing and hardening
- [ ] M65 — Open-source release

## Current Progress

**Completed:** M01 — Environment Setup  
**In progress:** M02 — Monorepo Architecture  
**Next milestone:** M03 — Electron Desktop Shell (after M02 verification)

### M02 Verification Checklist

- [x] Root package.json created
- [x] pnpm-workspace.yaml created
- [x] .npmrc created
- [x] .gitignore created
- [x] README.md created
- [x] packages/app-config/package.json created
- [x] packages/app-config/src/brand.ts created
- [x] packages/app-config/src/index.ts created
- [x] Git initialized
- [x] pnpm install completed
- [ ] Workspace package configuration verified
- [ ] PROJECT_STATUS.md committed to Git

## Important Security Requirements

- Default-deny permission policy.
- Filesystem access restricted to approved project folders.
- Terminal commands require risk assessment and approval.
- Network and browser access require explicit permission.
- Secrets must be redacted from logs and cloud-model prompts by default.
- No secret or project data should leave the user's PC without informed permission.
- `.env` access is permitted only when explicitly authorized.
- Secret scanning must protect Git commits and pushes.
- UI approval alone is not a complete security boundary; OS-level restrictions are also required.

## Development Rules

1. Complete and verify one milestone before moving to the next.
2. Update this file whenever a milestone is completed.
3. Keep the product modular and extensible.
4. Do not hardcode the product name across the codebase.
5. Provide complete, copy-paste-ready code and exact file paths.
6. Test every meaningful implementation before marking it complete.
7. Never claim a feature is secure or complete without verification.

---

**Last recorded stage:** M02 — Monorepo Architecture  
**Status:** In progress