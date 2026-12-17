import { $fetch, createPage, setup } from "@nuxt/test-utils/e2e"
import { describe, expect, it } from "vitest"

// Runs a production build, so the app is in locked mode and the dev-only
// fakes and test login are off.
describe("app", async () => {
  // Uses the installed Google Chrome, so Playwright needs no browser download.
  await setup({
    browser: true,
    browserOptions: { type: "chromium", launch: { channel: "chrome" } },
    env: { NUXT_APP_SECRET: "e2e-secret-at-least-32-characters-long" },
  })

  it("serves the health endpoint", async () => {
    expect(await $fetch("/api/health")).toEqual({ status: "ok" })
  })

  it("rejects chat requests without a session", async () => {
    await expect($fetch("/api/chats")).rejects.toThrow("401")
  })

  it("sends a visitor to the login page", async () => {
    const page = await createPage("/")
    await page.getByRole("button", { name: "Login with GitHub" }).waitFor()
    expect(new URL(page.url()).pathname).toBe("/login")
  })
})
