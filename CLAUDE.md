# CLAUDE.md

Premysl: Lukas's single-tenant, self-hosted AI chat assistant. Nuxt 4, Nitro, Drizzle/SQLite (local file on the VPS in prod), NuxtHub (DB + Blob), Vercel AI SDK.

## Commands

Use `vp` (Vite+), not pnpm/npm.

- `vp run dev` — dev server on :5040
- `vp check --fix` — format, oxlint and type-check `.ts` files. Fast; use it often.
- `vp run lint` — ESLint for Vue `<template>` rules only; oxlint covers scripts.
- `vp run verify` — full gate: `vp check` → `eslint .` → `nuxt typecheck` → `fallow dead-code` → `nuxt build` → `vp test`. Run before pushing. Pre-commit runs `vp check --fix` on staged files; pre-push runs `lint` and `typecheck`.
- `vp test` — Vitest projects: `test/unit/` (plain), `test/nuxt/` (`mountSuspended`; wrap components that use tooltips in `UApp`), `test/e2e/` (production build, locked mode, installed Chrome).
- `vp run db:generate` / `vp run db:migrate` — Drizzle migrations. Never hand-edit applied migrations.

Formatting is owned by the vp formatter, not ESLint. oxc lint (in `vite.config.ts`) is strict and type-aware.

## Imports

Own code is imported explicitly (`imports.scan: false`, `components.dirs: []`); Vue, Nuxt and module APIs (`ref`, `useFetch`, `U*`) stay auto-imported. If something has no import, it comes from the framework or a module.

- `~/` for `app/`, `#shared/` for `shared/`; relative paths only for siblings.
- Lazy components: `defineAsyncComponent(() => import("~/components/Foo.vue"))`.
- Server code imports helpers from `nuxt/server`, not `h3` (compatibility version 5). Its own utils in `server/utils/` are still auto-imported.

## Access model (terms defined in GLOSSARY.md — use them exactly)

- **Open mode** (`NUXT_PUBLIC_REQUIRE_AUTH` off, dev default): ungated; every request resolves to the fixed anonymous **local user** (`id: "local"`).
- **Locked mode** (on, prod default): only the **owner** (`NUXT_OWNER_GITHUB_HANDLE`, case-insensitive) gets a session. Fails closed.
- **Adoption**: first owner login reassigns all local-user chats to the account.

Server gate: `requireRequestUser(event)` (`server/utils/auth.ts`) — call it in every handler touching user data. OAuth + adoption in `server/routes/auth/github.get.ts`. `ownerGithubHandle` is server-only, never sent to the client.

## AI layer (direct providers, not the Gateway)

- `shared/utils/models.ts` — single source of truth for models, keyed by short name (`haiku`, `sonnet`). `isModelKey()` validates at the API boundary.
- `server/utils/ai-models.ts` — `resolveModel(key)` → direct AI SDK provider instance; each uses its own key (e.g. `ANTHROPIC_API_KEY`).
- `server/api/chats/[id].post.ts` — core chat endpoint (streaming, per-provider tools in `buildTools()`, reasoning in `PROVIDER_OPTIONS`, lazy titles). To add a model: extend `MODELS`, then `buildTools`/`PROVIDER_OPTIONS` if needed.

Custom tools in `shared/utils/tools/`, rendered by `app/components/chat/tool/`.

## Offline dev / test mode

- `NUXT_FAKE_EXTERNALS=1` (dev-only, fails closed in prod via `import.meta.dev`) is the single switch that replaces the LLM, GitHub, and Voyage boundaries with deterministic offline fakes (`server/utils/fake-externals.ts`, gated by `fakeExternalsEnabled()`). It also enables `GET /auth/test-login` and `GET /test/seed-repo`. No keys/PAT/network needed. Never wire any fake into the UI.
- Runtime config values are zod schemas in `nuxt.config.ts`; Nuxt coerces env overrides, so `NUXT_*=1` arrives as `true`.
- `vp dev`/`nuxt dev` read flags from `.env` only; inline `NUXT_*` on the command line does not reach the server. To run with flags without touching `.env`: `./node_modules/.bin/nuxt dev --dotenv <file>`. See `dev-server-env-injection` memory.

## Notes

- Server imports NuxtHub virtual modules (`hub:db`); fallow/tsc can't resolve them — `nuxt build`/`typecheck` are the real check.
- Deploys to Coolify, built with Railpack (`railpack.json`); push to `main` auto-deploys. See `coolify-deploy` memory.
