import { createError, defineEventHandler, getRouterParams } from "nuxt/server"
import { db, schema } from "hub:db"
import { and, eq } from "drizzle-orm"
import { z } from "zod"

// Unlink a repository: delete its record and remove its snapshot from disk, so
// it can never resurface in a search result (visual spec).
export default defineEventHandler(async (event) => {
  const { id: userId } = await requireRequestUser(event)
  const { id } = z.object({ id: z.string() }).parse(getRouterParams(event))

  const row = await db.query.linkedRepositories.findFirst({
    where: () =>
      and(eq(schema.linkedRepositories.id, id), eq(schema.linkedRepositories.userId, userId)),
  })
  if (!row) {
    throw createError({ status: 404, statusText: "Linked repository not found" })
  }

  // Remove the RAG chunk rows and their FTS entries before the repo row so
  // nothing is left behind (the FTS table is standalone, not FK-cascaded).
  await deleteRepoChunks(id)
  await db
    .delete(schema.linkedRepositories)
    .where(and(eq(schema.linkedRepositories.id, id), eq(schema.linkedRepositories.userId, userId)))
  await deleteSnapshotDir(row.snapshotPath)

  return { ok: true }
})
