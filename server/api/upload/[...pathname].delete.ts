import { createError, defineEventHandler, getRouterParams, setResponseStatus } from "nuxt/server"
import { blob } from "hub:blob"
import { z } from "zod"

export default defineEventHandler(async (event) => {
  const { username } = await requireRequestUser(event)

  const paramsSchema = z.object({
    pathname: z.string().min(1),
  })
  const { pathname } = paramsSchema.parse(getRouterParams(event))

  if (!pathname.startsWith(`${username}/`)) {
    throw createError({
      status: 403,
      statusText: "You do not have permission to delete this file",
    })
  }

  await blob.del(pathname)

  setResponseStatus(event, 204)
})
