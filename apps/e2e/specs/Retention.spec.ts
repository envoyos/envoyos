import { expect } from "@playwright/test"

import { previewTest } from "../fixtures/Isolation.ts"
import { origins } from "../fixtures/Origins.ts"

const consoleOrigin = origins.api.replace("api.", "console.")

previewTest("Console keeps a changed deleted-files window in the preview", async ({ page }) => {
  await page.goto(consoleOrigin + "/retention?preview=household")
  const files = page.getByLabel("Deleted files", { exact: true })
  const range = page.locator("#retention-files-range")

  await expect(files).toHaveValue("7")
  await expect(range).toHaveText("1 to 90 days. Default 7.")
  await expect(page.getByText("Space is freed after this many days.")).toBeVisible()
  await expect(page.getByText("Leftover files in storage reached its time limit.")).toBeVisible()
  await expect(page.getByText("Checked once a week.")).toBeVisible()

  await files.fill("0")
  await expect(range).toHaveText("Keep at least 1 day.")
  await page.getByRole("button", { name: "Save changes" }).click()
  await expect(files).toHaveAttribute("aria-invalid", "true")
  await expect(page.getByText("Retention saved")).toHaveCount(0)

  await files.fill("21")
  await page.getByRole("button", { name: "Save changes" }).click()
  await expect(page.getByRole("region", { name: "Notifications" })).toContainText("Retention saved")

  // The preview world lives in this tab, so leave and return inside the app instead of reloading.
  const pages = page.getByRole("navigation", { name: "Data pages" })
  await pages.getByRole("link", { name: "Uploads" }).click()
  await expect(files).toHaveCount(0)
  await pages.getByRole("link", { name: "Retention" }).click()
  await expect(files).toHaveValue("21")
  await expect(page.getByRole("button", { name: "Save changes" })).toBeDisabled()
})
