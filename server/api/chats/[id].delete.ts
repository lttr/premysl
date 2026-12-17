import { createError, defineEventHandler, getRouterParams } from "nuxt/server"
import { blob } from "hub:blob"
import { db, schema } from "hub:db"
import { and, eq } from "drizzle-orm"
import { z } from "zod"

export default defineEventHandler(async (event) => {
  const { id: userId, username } = await requireRequestUser(event)
  const { id } = z.object({ id: z.string() }).parse(getRouterParams(event))

  const chat = await db.query.chats.findFirst({
    where: () => and(eq(schema.chats.id, id), eq(schema.chats.userId, userId)),
  })

  if (!chat) {
    throw createError({
      status: 404,
      statusText: "Chat not found",
    })
  }

  const chatFolder = `${username}/${id}`

  try {
    const { blobs } = await blob.list({
      prefix: chatFolder,
    })

    if (blobs.length > 0) {
      await Promise.all(
        blobs.map(async (b) =>
          blob.del(b.pathname).catch((error: unknown) => {
            console.error("[delete-chat] Failed to delete file:", b.pathname, error)
          }),
        ),
      )
    }
  } catch (error) {
    console.error("Failed to list/delete chat files:", error)
  }

  return db
    .delete(schema.chats)
    .where(and(eq(schema.chats.id, id), eq(schema.chats.userId, userId)))
    .returning()
})
