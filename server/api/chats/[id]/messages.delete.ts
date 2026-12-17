import { createError, defineEventHandler, getRouterParams, readValidatedBody } from "nuxt/server"
import { db, schema } from "hub:db"
import { and, asc, eq, inArray } from "drizzle-orm"
import { z } from "zod"

export default defineEventHandler(async (event) => {
  const { id: userId } = await requireRequestUser(event)

  const { id } = z.object({ id: z.string() }).parse(getRouterParams(event))

  const { messageId, type } = await readValidatedBody(event, (data) =>
    z.object({ messageId: z.string(), type: z.enum(["edit", "regenerate"]) }).parse(data),
  )

  const chat = await db.query.chats.findFirst({
    where: () => and(eq(schema.chats.id, id), eq(schema.chats.userId, userId)),
  })

  if (!chat) {
    throw createError({ status: 404, statusText: "Chat not found" })
  }

  const allMessages = await db
    .select({ id: schema.messages.id, role: schema.messages.role })
    .from(schema.messages)
    .where(eq(schema.messages.chatId, id))
    .orderBy(asc(schema.messages.createdAt), asc(schema.messages.id))

  const targetIndex = allMessages.findIndex((m) => m.id === messageId)
  const targetMessage = allMessages[targetIndex]
  if (targetIndex === -1 || !targetMessage) {
    throw createError({ status: 404, statusText: "Message not found" })
  }

  const targetRole = targetMessage.role
  if (type === "edit" && targetRole !== "user") {
    throw createError({ status: 400, statusText: "Can only edit user messages" })
  }
  if (type === "regenerate" && targetRole !== "assistant") {
    throw createError({ status: 400, statusText: "Can only regenerate assistant messages" })
  }

  const startIndex = type === "edit" ? targetIndex + 1 : targetIndex
  const idsToDelete = allMessages.slice(startIndex).map((m) => m.id)

  if (idsToDelete.length > 0) {
    await db.delete(schema.messages).where(inArray(schema.messages.id, idsToDelete))
  }

  return { success: true }
})
