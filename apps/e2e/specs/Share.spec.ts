/**
 * Share previews: redeeming a link and resuming an upload.
 */
import { expect } from "@playwright/test"

import { previewTest } from "../fixtures/Isolation.ts"
import { origins } from "../fixtures/Origins.ts"

// Each test builds its own state, in a preview world, with mocked routes or on a page no other test changes, so the
// file's tests run across workers instead of one after another.
previewTest.describe.configure({ mode: "parallel" })

previewTest("Share redeems a link in preview", async ({ page }) => {
  const message = page.locator("#message")

  await page.goto(origins.share + "/?preview=file")
  await page.getByRole("button", { name: "Open shared item" }).click()
  await expect(page.getByRole("heading", { name: "Project notes.txt" })).toBeVisible()
  await expect(page.locator("#preview")).toContainText("Release checklist")

  await page.getByRole("button", { name: /^Preview controls/ }).click()
  await page.getByRole("navigation", { name: "Preview sections" }).getByRole("button", { name: "Go to" }).click()
  await page.getByRole("button", { name: /Budget, with a passphrase/ }).click()

  await page.getByRole("button", { name: "I have a passphrase" }).click()
  await page.getByLabel("Passphrase").fill("south-harbor")
  await page.getByRole("button", { name: "Open shared item" }).click()
  await expect(message).toContainText("Couldn’t open this link.")
  await page.getByLabel("Passphrase").fill("north-harbor")
  await page.getByRole("button", { name: "Open shared item" }).click()
  await expect(page.getByRole("heading", { name: "Budget.csv" })).toBeVisible()
})

previewTest("Share previews let recipients pause and resume a file through the served upload API", async ({ page }) => {
  await page.goto(origins.share + "/?preview=drop")
  await page.getByRole("button", { name: "Open shared item" }).click()
  await page.getByLabel("File to send").setInputFiles({
    name: "draft.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("Private draft")
  })
  await expect(page.getByText("draft.txt")).toBeVisible()
  await page.getByRole("button", { name: "Send file" }).click()
  await page.getByRole("button", { name: "Pause upload" }).click()
  await expect(page.locator("#message")).toHaveText("Upload paused. Resume with the same file or discard it.")
  await page.getByRole("button", { name: "Resume upload" }).click()
  await expect(page.locator("#message")).toHaveText("File sent.")
  await expect(page.getByRole("button", { name: "Send file" })).toBeDisabled()
})
