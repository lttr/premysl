export default defineNuxtRouteMiddleware((to, from) => {
  if (import.meta.server) return

  const toId = "id" in to.params ? to.params.id : undefined
  const fromId = "id" in from.params ? from.params.id : undefined
  if (toId !== undefined && toId.length > 0 && fromId !== undefined && fromId.length > 0) {
    to.meta.viewTransition = false
  }
})
