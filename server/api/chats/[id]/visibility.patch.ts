import { createError, defineEventHandler, getRouterParams, readValidatedBody } from "nuxt/server"
import { db, schema } from "hub:db"
import { and, eq } from "drizzle-orm"
import { z } from "zod"

export default defineEventHandler(async (event) => {
  const { id: userId } = await requireRequestUser(event)

  const { id } = z.object({ id: z.string() }).parse(getRouterParams(event))

  const { visibility } = await readValidatedBody(event, (data) =>
    z.object({ visibility: z.enum(["public", "private"]) }).parse(data),
  )

  const chat = await db.query.chats.findFirst({
    where: () => and(eq(schema.chats.id, id), eq(schema.chats.userId, userId)),
  })

  if (!chat) {
    throw createError({ status: 404, statusText: "Chat not found" })
  }

  const [updated] = await db
    .update(schema.chats)
    .set({ visibility })
    .where(and(eq(schema.chats.id, id), eq(schema.chats.userId, userId)))
    .returning()

  if (!updated) {
    throw createError({ status: 404, statusText: "Chat not found" })
  }

  return updated
})
