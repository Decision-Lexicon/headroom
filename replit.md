# Headroom

Headroom is a guided work-pattern assessment and coaching app that helps people understand cognitive load, burnout risk, and sustainable ways of working.

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — run the API server
- `pnpm --filter @workspace/headroom run dev` — run the Headroom web app
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from the OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- Headroom account sign-in uses Google OpenID Connect through `/api/google/login` and
  `/api/google/callback`. The legacy Replit OIDC route remains at `/api/login` for
  compatibility but is not linked by the product UI.
- The existing Google OAuth client must register these production callback URLs:
  `https://headroomapp.co/api/google/callback`,
  `https://www.headroomapp.co/api/google/callback`,
  `https://headroomapp.co/api/headroom/google/callback`, and
  `https://www.headroomapp.co/api/headroom/google/callback`.
- Google account sign-in requests `openid email profile`; Calendar uses the separate
  `/api/headroom/google/callback` flow and requests only
  `https://www.googleapis.com/auth/calendar.readonly`.
- Headroom's product data is served by the native Express API and the shared Drizzle/PostgreSQL schema.

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- Web: React, Vite, TanStack Router, Tailwind CSS
- Product backend: Google OpenID Connect, Express 5, and PostgreSQL + Drizzle ORM
- Validation: Zod (`zod/v4`), `drizzle-zod`
- API codegen: Orval (from OpenAPI spec)
- Build: esbuild (CJS bundle)

## Where things live

- `artifacts/headroom/src/pages/` — migrated Headroom screens
- `artifacts/headroom/src/components/` — shared landing, quiz, dashboard, results, and UI components
- `artifacts/headroom/src/routes/` — client-side TanStack Router route definitions
- `artifacts/headroom/src/lib/headroom-api.ts` — browser adapter for native Headroom API and auth calls
- `artifacts/headroom/src/styles.css` — Headroom theme and global styles
- `artifacts/headroom/public/` — migrated logo, avatar, favicon, and social assets
- `artifacts/api-server/` and `lib/` — shared workspace API and database foundation

## Architecture decisions

- Headroom is a client-side Vite app in Replit; the original Lovable/TanStack Start and Supabase browser wrappers were removed from the product path.
- The native API preserves the existing Headroom operation names and payload shapes while persisting to PostgreSQL.
- Authentication uses the provider redirect flow; the app does not collect passwords or retain email magic-link forms.
- Stripe and Google Calendar are provider adapters and return explicit configuration errors until their server-side settings are supplied.

## Product

- Free cognitive-load and burnout-risk assessment
- Role and work-pattern questions with results and archetype profiles
- Returning-user dashboard with longitudinal trends and pattern watch
- Calendar context, AI coach, interventions, and sharing
- Login, privacy, admin, and reviewer routes

## User preferences

- Preserve the existing Headroom product and copy during migration; avoid replacing working flows with mock data.

## Gotchas

- Artifact builds need `PORT` and `BASE_PATH` from the managed workflow; use the artifact typecheck for the normal workspace check.

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
