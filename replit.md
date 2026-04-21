# Workspace

## Overview

pnpm workspace monorepo using TypeScript. Each package manages its own dependencies.

## Stack

- **Monorepo tool**: pnpm workspaces
- **Node.js version**: 24
- **Package manager**: pnpm
- **TypeScript version**: 5.9
- **API framework**: Express 5
- **Database**: PostgreSQL + Drizzle ORM
- **Validation**: Zod (`zod/v4`), `drizzle-zod`
- **API codegen**: Orval (from OpenAPI spec)
- **Build**: esbuild (CJS bundle)

## Key Commands

- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- `pnpm --filter @workspace/api-server run dev` — run API server locally

See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details.

## Artifacts

### NexusControl (artifacts/nexus-control)
- **Type**: Expo mobile app
- **Stack**: React Native + Expo Router + React Query + react-native-svg + AsyncStorage
- **Purpose**: Mobile app to manage an Android phone-server via HTTP/HTTPS REST API + WebSockets exposed by Tailscale Serve
- **Screens**:
  - `app/(tabs)/index.tsx` (alias: services.tsx) — Manage services (start/stop), real-time logs via WebSocket
  - `app/(tabs)/monitoring.tsx` — System monitoring (CPU, RAM, storage, battery, network) with live charts via WebSocket
  - `app/(tabs)/files.tsx` — File manager (browse, download, delete) with search
  - `app/(tabs)/scripts.tsx` — Script runner with live log stream via WebSocket modal
  - `app/(tabs)/tailnet.tsx` — Tailscale device list + tailnet status
  - `app/(tabs)/settings.tsx` — Server URL / WebSocket URL configuration (persisted to AsyncStorage)
- **Key files**:
  - `lib/api.ts` — Full REST API client (ApiClient class)
  - `context/ServerContext.tsx` — Server config context with AsyncStorage persistence
  - `hooks/useApiClient.ts` — React hook returning the ApiClient instance
  - `hooks/useWebSocket.ts` — WebSocket hook with auto-connect/disconnect
  - `constants/colors.ts` — Dark theme color palette (navy/cyan)
- **Design**: Dark navy (#0a0e1a) + cyan accent (#00d4ff) + Inter font
- **Auth**: Via Tailscale identity (no SSH, no shell, no Termux)
