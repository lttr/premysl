---
name: dependency-update
description: Weekly upkeep run for Premysl. Updates dependencies through /maintenance:dependency-update and lists what the new versions let the app do better. Opens at most one PR and never merges it.
---

# Dependency update

Follow the **`/maintenance:dependency-update`** skill end to end. Where it and
this file disagree, this file wins. If the skill is missing, stop and say so.

## Project facts

- **Base branch** is `main`. Merging deploys to production (Coolify), so the
  run opens a PR and never merges it.
- **The gate** is `vp run verify`, run bare. Its last step, `vp test`, runs
  e2e tests in Google Chrome (`channel: "chrome"`). If Chrome is missing, run
  `vpx playwright-core install --with-deps chrome` once. If that fails, run
  `vp test --project unit --project nuxt` instead of the e2e project, and list
  e2e under **Not verified**. Never change the test's browser setup.
- **No secrets are needed.** Build and tests run without `.env`. To see a
  change in the running app, start it with the `run-app` skill and its offline
  fakes (`NUXT_FAKE_EXTERNALS`), which replace the LLM, GitHub and Voyage.
- **Workarounds** are recorded as `# ISSUE:` / `# DELETE WHEN:` comments in
  `pnpm-workspace.yaml`.
- **The run note** goes to `.aiwork/{TODAY}_dep-update/notes.md`.

## Groups that move together

- **Nuxt:** `nuxt`, `@nuxt/*`, `vue`, `vue-router`.
- **Vite+:** the `vite`, `vite-plus` and `vitest` catalog rows in
  `pnpm-workspace.yaml` are exact pins, out of scope for the scan. Bump them
  only to a new `vite-plus` release, all three at once: `vite` to the
  `@voidzero-dev/vite-plus-core` version and `vitest` to the version that
  release depends on. Read both from `vp toolchain` and the installed
  `vite-plus/package.json` after the bump. Then run `vp migrate`.
- **AI SDK:** `ai`, `@ai-sdk/*`.
- **Comark:** `@comark/*`.
- **Lint:** `eslint`, `@nuxt/eslint`, `eslint-plugin-oxlint`,
  `eslint-config-prettier`.
- **Types:** `typescript`, `vue-tsc`.
- **Data:** `@nuxthub/core`, `drizzle-orm`, `drizzle-kit`, `@libsql/client`.
- **Tests:** `@nuxt/test-utils`, `@vue/test-utils`, `happy-dom`,
  `playwright-core`.

## Majors the gate can't judge

The gate runs on fakes and a locked production build. It can't see:

- **AI SDK and providers** talking to live model APIs (streaming, tools,
  reasoning parts).
- **`nuxt-auth-utils`**: GitHub OAuth, sessions, owner adoption.
- **`@nuxthub/core`**: the production database and blob storage.

A major in these goes in its own PR with the release-note link, and the PR
body says what to check by hand after deploy.

## New possibilities

Read the release notes of everything that moved once more, asking what the
new version lets this app do better: a workaround or setting a new default
makes unnecessary, a deprecation the code still uses, a new API that replaces
code the app has. Check only what the app uses. Don't implement these; list
each in the PR body under **Proposals**, with the source link and the files it
would touch.
