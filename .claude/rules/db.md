---
paths:
  - "server/db/**"
  - "server/utils/rag*.ts"
---

# Database (SQLite + Drizzle via NuxtHub)

- Change the schema in `server/db/schema.ts`, then `vp run db:generate` and `vp run db:migrate`. Commit the generated migration; never edit applied migrations by hand.
- Get the client from `hub:db` (`import { db, schema } from "hub:db"`); don't create a second client.
- The DB file lives in `.data/` (gitignored, copied into new worktrees).
- Vector and FTS5 queries are raw `sql` through `db.run` / `db.all` / `db.batch`; the typed builder can't express them.
