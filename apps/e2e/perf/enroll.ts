import { randomUUID } from "node:crypto"
import { dir, launch } from "./fixture.ts"
const browser = await launch()
const ctx = await browser.newContext({ ignoreHTTPSErrors: true })
const page = await ctx.newPage()
page.setDefaultTimeout(13000)
try {
  await page.goto("https://console.example.test/")
  await page.waitForURL("https://home.example.test/auth?setup&destination=console")
  await page.getByRole("textbox", { name: "Workspace name", exact: true }).fill("Studio")
  if (await page.locator("#secret").isVisible()) throw Error("Unexpected protected enrollment")
  await page.locator("#setup-options [name=username]").fill("casey")
  await page.locator("#setup-options [name=password]").fill(randomUUID())
  await page.getByLabel("Display name").fill("Casey")
  await page.getByRole("button", { name: "Set up workspace", exact: true }).click()
  await page.locator("#codes").waitFor()
  await page.locator("#continue").click()
  await page.waitForURL("https://console.example.test/**")
  await ctx.storageState({ path: dir + "/session.json" })
} finally {
  await browser.close()
}
