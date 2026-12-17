---
status: draft
glossary_terms:
  [Snapshot, Refresh, RAG retrieval, Linked repository, GitHub connection, Owner, Locked mode, Open mode]
adrs:
  [
    0001-github-oauth-for-repo-linking,
    0002-repo-retrieval-via-archive-and-ripgrep,
    0003-rag-retrieval-via-libsql-vectors-and-fts5,
  ]
source: "Notes MCP: live access to my GitHub notes from Claude" (Claude Doc, 2026-12-17)
---

# PRD: Notes MCP (phase 3)

## Problem Statement

The owner keeps personal notes as thousands of markdown files across several
GitHub repositories, some private, edited daily. Premysl can already search them
(grep and RAG retrieval over **snapshots**), but only from inside its own chat UI.
The owner wants to talk about the notes in Claude (claude.ai web, desktop, mobile,
and voice) without setting up a Claude Project. Two things block that:

1. Claude cannot reach Premysl's search. There is no MCP endpoint.
2. Snapshots go stale. A **refresh** is a manual button press that re-downloads
   and re-embeds the whole repository, so a note edited this morning is invisible
   until the owner remembers to refresh.

## Solution

Expose Premysl's existing retrieval to Claude as a remote MCP server at `/mcp`,
added in Claude as a custom connector. It offers two tools: `search` (the existing
hybrid RAG retrieval) and `read_file` (a whole file from a snapshot). Claude
searches, then reads the files it needs.

Keep snapshots fresh without the owner's involvement. A GitHub push webhook
triggers an incremental refresh that updates only the changed files in the
snapshot and the RAG index. A reconcile pass on server start and on a schedule
catches any webhook that was missed.

The source doc assumed OAuth 2.1 with dynamic client registration (via Better
Auth) was required. It is not, at least to start. Claude's custom connectors
support a static request header (`Authorization: Bearer <token>`) on all plans,
entered once when the connector is added. This is a credential in a header, not
in the URL, so the doc's objection to "a password sitting in a link" does not
apply. For one user, a long random bearer token is the right first step. OAuth
stays as a later phase, only if the header approach fails on a surface the owner
needs (see Open Questions).

## User Stories

### Using notes from Claude

1. As the owner, I want to add Premysl as a custom connector in Claude once, so
   that every chat, including voice and mobile, can use my notes without a
   project.
2. As the owner, I want Claude to find notes phrased differently from my
   question, so that recall does not depend on guessing my exact wording.
3. As the owner, I want Claude to read a whole note after finding it, so that
   answers use full context and not a three-chunk excerpt.
4. As the owner, I want every result to carry the repository, path, a GitHub link
   and the last-changed date, so that Claude can cite and weigh recency.
5. As the owner, I want the search to cover all my linked repositories at once,
   so that I never name a repository.

### Freshness

6. As the owner, I want a note I pushed to be searchable within about a minute,
   with no manual step.
7. As the owner, I want a push that touches three files to re-embed only those
   three files, so that freshness does not cost a full re-index.
8. As the owner, I want a missed webhook (server down, deploy in progress) to be
   caught up automatically, so that the index never silently drifts.
9. As the owner, I want to see per repository when it last synced and whether the
   last sync failed, so that I can trust what Claude sees.
10. As the owner, I want the manual refresh button to keep working as a full
    rebuild, so that I have an escape hatch.

### Access and safety

11. As the owner, I want `/mcp` to reject every request without the connector
    token, in both open and locked mode, so that the endpoint is never exposed.
12. As the owner, I want the webhook endpoint to reject any payload whose GitHub
    signature does not verify.
13. As the owner, I want to rotate the connector token by changing one
    environment variable.
14. As the owner, I want the MCP tools to be read-only, so that a confused or
    prompt-injected Claude cannot change anything.

## Implementation Decisions

### MCP endpoint

- Use `@nuxtjs/mcp-toolkit`. Tools are defined with `defineMcpTool` under
  `server/mcp/tools/`. The endpoint defaults to `/mcp` over streamable HTTP.
- Tools reuse the retrieval core directly: `search` calls `searchRagChunks`,
  `read_file` reads from the snapshot directory. The chat endpoint's tools stay
  as they are. Both call the same functions in `server/utils/`.
- `search(query, limit?)` returns the existing `repoSearchSnippet` shape. Default
  top-k rises from 3 to 8 for MCP, because Claude follows up with `read_file`
  rather than relying on the snippets alone. The chat path keeps 3.
- `read_file(repo, path)` returns the full file text, commit-pinned URL and
  last-changed date. Files over a size cap (around 100 KB) return a line window
  with `startLine` and a `truncated` flag. The path is resolved inside the
  snapshot directory and rejected if it escapes it (`..`, absolute paths,
  symlinks).
- Tool descriptions are written for conversational use: "search the owner's
  personal notes", not "search linked repositories".
- No `list_files` or `list_repos` tool in the first cut. Add one only if real use
  shows Claude needs to browse.

### MCP authentication

- `/mcp` requires `Authorization: Bearer <NUXT_MCP_TOKEN>`, compared in constant
  time. An unset or empty token disables the endpoint (fail closed), in every
  access mode.
- A valid token resolves to the owner's user id: the `users` row whose username
  matches `NUXT_OWNER_GITHUB_HANDLE` in locked mode, the local user in open mode.
  This keeps all queries scoped by `userId` like the rest of the app.
- A missing or wrong token returns `401`. No `WWW-Authenticate` resource metadata
  is sent, so Claude does not attempt OAuth discovery.
- OAuth 2.1 (authorization server with PKCE, CIMD or DCR, refresh tokens) is
  deferred to a later phase and gets its own ADR if needed. Better Auth's MCP
  plugin remains the candidate, but it would replace or sit beside
  `nuxt-auth-utils`, which is a large change for one user.

### Persisted GitHub connection

- Webhook-driven refresh runs with no owner session, so the session-only token of
  ADR 0001 is not enough. The owner's GitHub OAuth token is persisted at login,
  encrypted at rest with a key derived from `NUXT_SESSION_PASSWORD`, in a new
  `github_connections` table keyed by user id. This is the "persisted token can be
  added later" option ADR 0001 left open.
- OAuth App tokens do not expire, so there is no refresh logic. A `401` from
  GitHub marks the connection as invalid, and sync stops until the next owner
  login replaces the token.

### Webhook-driven incremental refresh

- One endpoint, `POST /webhooks/github`, receives `push` events. It verifies
  `X-Hub-Signature-256` (HMAC-SHA256 with `NUXT_GITHUB_WEBHOOK_SECRET`) over the
  raw body, ignores pushes to non-default branches and unknown repositories,
  enqueues a sync for the matching linked repository, and returns `202`
  immediately. GitHub gives webhook deliveries 10 seconds.
- Webhooks are registered by Premysl through the GitHub API on link and removed
  on unlink. The `repo` scope covers repository hooks. The hook id is stored on
  the linked-repository row. Registration failure does not fail the link; the
  repository simply relies on reconcile until it is fixed.
- A sync brings a repository from its stored `commitSha` to the current head of
  the default branch:
  1. Call the compare API (`base...head`) for the changed file list with status
     (added, modified, removed, renamed).
  2. Filter to markdown paths.
  3. Fetch each changed file's content at the head commit and write it into the
     snapshot. Delete removed files and the old path of renamed files.
  4. Update the dates manifest for changed paths. The last-changed date of a
     changed file is the date of the newest commit in the compare range that
     touched it, falling back to the head commit date.
  5. Re-chunk and re-embed only the changed files, then delete and insert their
     chunk rows and FTS rows in one transaction per sync.
  6. Store the new `commitSha` and `lastSyncedAt`.
- Fall back to the existing full refresh when the compare API cannot describe the
  change: a force push where base is no longer an ancestor, more than 300 changed
  files (the compare API's file limit), or no stored base.
- Syncs run in-process through a per-repository queue: at most one sync per
  repository at a time. A webhook arriving during a sync marks the repository
  dirty, and the queue runs once more after the current sync ends. Each run
  targets the head at its start, so bursts of pushes coalesce. The VPS runs a
  single Node process, so an in-memory queue is enough; the reconcile pass
  covers anything lost on restart.
- Reconcile: on server start and every 15 minutes (Nitro scheduled task), compare
  each linked repository's stored SHA with the remote head and enqueue a sync
  where they differ.

### Long-running indexing

- First link of a large repository and full refreshes move out of the request.
  The link and refresh handlers create or update the row with status `indexing`,
  enqueue the job, and return. The row gains `syncStatus` (`indexing` | `ready` |
  `failed`), `syncError`, and `lastSyncedAt`.
- The repository settings UI shows the status and last-synced time, and polls
  while a repository is `indexing`. A `failed` status shows the error and a retry
  button (the existing refresh).
- The all-or-nothing guarantee of ADR 0003 is kept per job: a failed full rebuild
  leaves the previous chunk rows in place; a failed incremental sync leaves the
  stored SHA unchanged so the next attempt retries the same range.

### Offline dev mode

- `NUXT_FAKE_EXTERNALS` gains fakes for the compare API, single-file content
  fetch and webhook registration, following `server/utils/fake-externals.ts`.
- A dev-only `POST /test/push` route (gated like `/test/seed-repo`) edits a file
  in the fake repository and calls the webhook handler with a correctly signed
  payload, so the whole sync path runs without GitHub.
- `/mcp` works under the fakes with a token from `.env`.

### Glossary and ADRs

- **Refresh** keeps its meaning (full owner-initiated rebuild). A new term,
  **Sync**, means the automatic incremental update from a push or reconcile. The
  glossary's "_Avoid_: sync" on Refresh moves to "_Avoid_: refresh" on Sync, and
  the "no webhook-driven refresh" sentences in Snapshot and Refresh are updated.
- New terms: **MCP endpoint**, **Connector token**.
- ADR 0004: MCP endpoint with static bearer-token auth (OAuth deferred).
- ADR 0005: Persisted GitHub connection and webhook-driven incremental sync.
  Supersedes the session-only token consequence of ADR 0001 and the "manual
  refresh only" consequences of ADR 0002 and ADR 0003.

## Testing Decisions

- No test runner is introduced, matching earlier phases. The gate is
  `vp run verify` plus manual checks under `NUXT_FAKE_EXTERNALS=1`.
- Pure seams worth isolating so they could be tested later: signature
  verification, the compare-to-changeset mapping (renames, removals, non-markdown
  filtering, fallback decision), and path containment for `read_file`.
- Manual checks:
  - `curl` `/mcp` with no token, a wrong token and the right token.
  - MCP Inspector against `/mcp`: list tools, run `search`, run `read_file`,
    try a `../` path.
  - `/test/push` edits a fake note; `search` finds the new text; only that
    file's chunk rows changed.
  - Stop the server, push, start it: reconcile catches the change.
  - In production: add the connector in claude.ai, ask a question in text, then
    in voice on mobile.

## Out of Scope

- OAuth 2.1 authorization server, CIMD or DCR (later phase if needed).
- Write tools (creating or editing notes).
- Non-markdown files.
- Exposing grep retrieval over MCP. The chat UI keeps both modes for comparison;
  MCP uses RAG only.
- Multiple users or per-user connector tokens.
- A separate web search UI. The existing chat UI covers it.

## Open Questions

- Does a static-header custom connector work in Claude voice mode and on mobile?
  Anthropic's connector docs say the shared auth layer backs claude.ai, Desktop,
  mobile and Cowork, but do not mention voice. Phase 1 settles this cheaply. If
  it fails, OAuth moves up.
- Are Voyage free-tier rate limits enough for a first full index of thousands of
  files? If not, the background job needs back-off and resume rather than
  all-or-nothing.
- Webhook per repository (current plan) or one GitHub App? Per-repository hooks
  fit ADR 0001's OAuth App choice and are fine for a handful of repositories.
