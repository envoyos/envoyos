import { expect, type Page } from "@playwright/test"
import { createHash } from "node:crypto"

import { origins } from "./Origins.ts"

export async function kitJourney(page: Page) {
  const source = Buffer.from("Personal OS shared upload")
  const fonts = new Set<string>()

  for (const app of ["alpha", "beta"] as const) {
    const screen = await page.context().newPage()
    const requests: Array<string> = []

    screen.on("request", (request) => {
      if (request.url().endsWith("/session")) requests.push(request.url())
    })
    await screen.goto(origins[app] + "/?kit")

    await screen.getByRole("button", { name: "Check API" }).click()
    await expect(screen.getByText("Connected to " + app)).toBeVisible()

    const accounts = screen.getByLabel("Account")
    await accounts.focus()
    await accounts.press("p")
    await expect(accounts).toHaveValue("east")
    const revoke = screen.getByRole("button", { name: "Revoke selection" })
    fonts.add(await revoke.evaluate((button) => getComputedStyle(button).fontFamily))
    await revoke.click()
    await expect(accounts).toHaveValue("")

    await screen.getByLabel("Upload").setInputFiles({ name: "kit.txt", mimeType: "text/plain", buffer: source })
    const status = screen.locator("output")
    await expect(status).toHaveText("complete", { timeout: 15000 })
    const id = await status.getAttribute("data-object")
    const download = await screen.request.get(origins.api + "/" + app + "/storage/objects/" + id + "/content")

    expect(download.status()).toBe(200)
    expect(createHash("sha256").update(await download.body()).digest("hex")).toBe(
      createHash("sha256").update(source).digest("hex")
    )
    expect(requests).toHaveLength(1)
    await screen.close()
  }

  expect(fonts.size).toBe(2)
}
