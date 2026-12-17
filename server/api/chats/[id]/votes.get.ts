import { createError, defineEventHandler, getRouterParams } from "nuxt/server"
import { db, schema } from "hub:db"
import { and, eq } from "drizzle-orm"
import { z } from "zod"

export default defineEventHandler(async (event) => {
  const { id: userId } = await requireRequestUser(event)

  const { id } = z.object({ id: z.string() }).parse(getRouterParams(event))

  const chat = await db.query.chats.findFirst({
    where: () => and(eq(schema.chats.id, id), eq(schema.chats.userId, userId)),
  })

  if (!chat) {
    throw createError({ status: 404, statusText: "Chat not found" })
  }

  return db.select().from(schema.votes).where(eq(schema.votes.chatId, id))
})
