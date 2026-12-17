# Plan: Notes MCP (phase 3)

Work breakdown for `prd.md`. Each phase ships on its own, passes `vp run verify`,
and is usable before the next one starts. Phase 1 answers the biggest unknown
(does a header-auth connector work in Claude voice and mobile) for the least
work, so it goes first.

## Phase 1: MCP endpoint with token auth

Goal: Claude can search and read the notes, with snapshots still refreshed by hand.

1. Add `@nuxtjs/mcp-toolkit` and register it in `nuxt.config.ts`. Check its
   current docs for the handler and middleware API before writing code.
2. Add `mcpToken` to `runtimeConfig` (`NUXT_MCP_TOKEN`, server-only) and to
   `.env.example`.
3. `server/utils/mcp-auth.ts`: MCP middleware that compares the bearer token in
   constant time (`crypto.timingSafeEqual`), fails closed when the token is
   unset, and resolves the owner's user id (owner `users` row in locked mode,
   local user in open mode). Set the result on `event.context`.
4. Extract a `readSnapshotFile(userId, repoFullName, path)` helper next to
   `server/utils/retrieval.ts`: look up the linked repository by user and name,
   resolve the path inside `snapshotPath`, reject escapes (realpath check),
   attach URL and last-changed date from the dates manifest, cap size.
5. Give `searchRagChunks` a `limit` parameter (default stays 3 for chat).
6. `server/mcp/tools/search.ts` and `server/mcp/tools/read-file.ts`: thin
   wrappers over the two helpers, with zod input schemas and descriptions
   written for conversation.
7. Fake mode: confirm `/mcp` works under `NUXT_FAKE_EXTERNALS=1` with a seeded
   repository.
8. Verify: curl without, with a wrong and with the right token; MCP Inspector
   tool calls; a `../../etc/passwd` path is rejected.
9. Deploy, add the custom connector in claude.ai with the `Authorization`
   header, test text chat, mobile, and voice. Record the result in
   `implementation-notes.md`.
10. Docs: ADR 0004, glossary terms **MCP endpoint** and **Connector token**,
    CLAUDE.md section on the MCP layer.

Exit: the owner asks Claude, by voice, about a note and gets a cited answer.

## Phase 2: Background indexing and sync status

Goal: link and refresh never time out, and the UI shows each repository's state.
This is a prerequisite for webhooks, which must answer in under 10 seconds.

1. Migration: add `syncStatus`, `syncError`, `lastSyncedAt` to
   `linked_repositories` (`vp run db:generate`).
2. `server/utils/sync-queue.ts`: in-process queue keyed by linked-repository id.
   One running job per repository, a dirty flag to coalesce requests that arrive
   during a run, and status updates on the row.
3. Move the snapshot download and `indexRepoChunks` out of `linked.post.ts` and
   `refresh.post.ts` into a `fullRefresh(repoId)` job. The handlers enqueue it
   and return the row with status `indexing`.
4. The job needs a GitHub token without a request. Until phase 3 it reads the
   token from the session at enqueue time and passes it to the job.
5. UI: status badge, last-synced time and error on each linked repository;
   poll while any repository is `indexing`. Ask whether a visual spec is wanted
   before building it.
6. If the first full index hits Voyage rate limits, add retry with back-off in
   `server/utils/voyage.ts`.

Exit: linking a repository with a thousand files returns at once and turns
`ready` without errors.

## Phase 3: Persisted GitHub connection

Goal: Premysl can call GitHub with no owner session.

1. Migration: `github_connections` table (`userId`, encrypted token, `status`,
   `updatedAt`).
2. `server/utils/github-connection.ts`: AES-256-GCM encrypt and decrypt with a
   key derived from `NUXT_SESSION_PASSWORD` (HKDF), `saveConnection`,
   `getConnectionToken(userId)`, and `markInvalid` on a GitHub `401`.
3. Save the token in `server/routes/auth/github.get.ts` after the owner check
   passes. The test-login route saves `NUXT_TEST_GITHUB_TOKEN` the same way.
4. Background jobs read the token through `getConnectionToken`. Remove the
   phase 2 stopgap.
5. Docs: start ADR 0005 (persisted connection part).

Exit: a refresh enqueued, then the session cookie deleted, still completes.

## Phase 4: Webhook-driven incremental sync

Goal: a push is searchable within about a minute and re-embeds only changed files.

1. Config: `NUXT_GITHUB_WEBHOOK_SECRET` and a public base URL used as the hook
   target.
2. `server/routes/webhooks/github.post.ts`: read the raw body, verify
   `X-Hub-Signature-256`, handle `ping` and `push`, match the repository and
   default branch, enqueue, return `202`.
3. On link, register the hook through `POST /repos/{owner}/{repo}/hooks`; on
   unlink, delete it. Migration adds `webhookId` to the row. A registration
   failure is logged and shown in the UI, and does not fail the link.
4. `server/utils/github.ts`: `compareCommits(base, head)` and
   `fetchFileAtRef(path, sha)`.
5. `server/utils/incremental-sync.ts`:
   - map the compare result to a changeset (write, delete, rename), markdown only;
   - decide fallback to `fullRefresh` (force push, over 300 files, no base);
   - apply the changeset to the snapshot directory and the dates manifest;
   - re-chunk and re-embed changed files;
   - one transaction that deletes and inserts chunk rows and FTS rows for those
     paths only;
   - update `commitSha` and `lastSyncedAt`.
6. Refactor `server/utils/rag.ts` so per-file delete and insert sit beside the
   existing whole-repository version, sharing the chunk and embed steps.
7. Fake mode: fake compare, file fetch and hook registration in
   `fake-externals.ts`; dev-only `POST /test/push` that edits a fake note and
   posts a signed payload to the webhook route.
8. Verify: `/test/push`, then `search` finds the new text; check that only that
   file's chunk rows changed (row ids of other files unchanged); a bad
   signature returns `401`.

Exit: edit a note on GitHub, ask Claude about it a minute later, get the new
content.

## Phase 5: Reconcile

Goal: missed webhooks never leave the index stale for long.

1. Enable Nitro scheduled tasks. Add a `sync:reconcile` task that runs every
   15 minutes and on server start.
2. For each linked repository with a valid connection: fetch the default-branch
   head and enqueue a sync when it differs from the stored SHA.
3. Verify: stop the server, push, start it; the change appears without a
   webhook.
4. Docs: finish ADR 0005, update GLOSSARY (**Sync**, revised **Refresh** and
   **Snapshot**), update CLAUDE.md.

## Later, only if needed

- **OAuth 2.1 for `/mcp`**, if phase 1 shows the header connector does not work
  on a surface the owner uses. Candidate: Better Auth's MCP plugin with CIMD,
  falling back to DCR. Claude's requirements: PKCE S256, redirect
  `https://claude.ai/api/mcp/auth_callback`, protected resource metadata whose
  `resource` equals the URL entered in Claude, `401` with
  `WWW-Authenticate: Bearer resource_metadata=...`, rotating refresh tokens,
  `invalid_grant` on a dead refresh token.
- A `list_files` tool, if Claude needs to browse rather than search.
- Raising chunk quality: split oversized sections into windows (deviation noted
  in the RAG phase).

## Risks

- **Voice support for header auth is undocumented.** Phase 1 tests it first.
- **Snapshot and index drift** if a sync dies between writing files and
  committing chunk rows. Order the work so the SHA updates last; a rerun of the
  same range is idempotent.
- **Encryption key tied to `NUXT_SESSION_PASSWORD`.** Rotating that password
  invalidates the stored GitHub token; the next owner login restores it. Document
  this.
- **Single process assumption.** The in-memory queue breaks if the app ever runs
  more than one instance. Fine on the current VPS; revisit if that changes.
