import { expect } from "@playwright/test"

import { previewTest } from "../fixtures/Isolation.ts"
import { origins } from "../fixtures/Origins.ts"

const consoleOrigin = origins.console

previewTest("Console keeps a changed deleted-files window in the preview", async ({ page }) => {
  await page.goto(consoleOrigin + "/retention?preview=household")
  const files = page.getByLabel("Deleted files", { exact: true })
  const problem = page.locator("#retention-files-problem")

  await expect(files).toHaveValue("7")
  await expect(problem).toHaveCount(0)
  await page.getByRole("button", { name: "Everything that gets cleaned up" }).click()
  const leftovers = page.getByRole("table", { name: "Cleanups" }).getByRole("row", {
    name: /Leftover files in storage/
  })
  await expect(leftovers).toContainText("Checked weekly")
  await expect(leftovers).toContainText("Continues next hour")

  await files.fill("0")
  await expect(problem).toHaveText("Keep at least 1 day.")
  await page.getByRole("button", { name: "Save changes" }).click()
  await expect(files).toHaveAttribute("aria-invalid", "true")
  await expect(page.getByText("Retention saved")).toHaveCount(0)

  await files.fill("21")
  await page.getByRole("button", { name: "Save changes" }).click()
  await expect(page.getByRole("region", { name: "Notifications" })).toContainText("Retention saved")

  // The preview world lives in this tab, so leave and return inside the app instead of reloading.
  const pages = page.getByRole("navigation", { name: "Files and backups pages" })
  await pages.getByRole("link", { name: "Uploads" }).click()
  await expect(files).toHaveCount(0)
  await pages.getByRole("link", { name: "Retention" }).click()
  await expect(files).toHaveValue("21")
  await expect(page.getByRole("button", { name: "Save changes" })).toBeDisabled()
})
