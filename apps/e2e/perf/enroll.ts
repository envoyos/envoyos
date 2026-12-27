import { NodeServices } from "@effect/platform-node"
import { Effect } from "effect"
import { randomUUID } from "node:crypto"

import { finishSetup } from "../fixtures/Setup.ts"
import { launch, requireFixture } from "./fixture.ts"
import { loadSettings } from "./Settings.ts"

const fixture = await loadSettings.pipe(
  Effect.flatMap(requireFixture),
  Effect.provide(NodeServices.layer),
  Effect.runPromise
)
const browser = await launch(fixture)
const ctx = await browser.newContext({ ignoreHTTPSErrors: true })
const page = await ctx.newPage()
page.setDefaultTimeout(13000)
try {
  await page.goto("https://console.example.test/")
  await page.waitForURL("https://home.example.test/auth?setup")
  await page.getByRole("textbox", { name: "Workspace name", exact: true }).fill("Studio")
  if (await page.locator("#secret").isVisible()) throw Error("Unexpected protected enrollment")
  await page.locator("#setup-options [name=username]").fill("casey")
  const password = randomUUID()
  await page.locator("#setup-options [name=password]").fill(password)
  await page.locator("#setup-options [name=repeat]").fill(password)
  await page.getByLabel("Display name").fill("Casey")
  await page.getByRole("button", { name: "Set up workspace", exact: true }).click()
  await page.locator("#codes").waitFor()
  await page.getByLabel("I saved these codes").check()
  await page.locator("#continue").click()
  await finishSetup(page)
  // One session answers Home and Console.
  await page.waitForURL("https://home.example.test/")
  await ctx.storageState({ path: fixture.dir + "/session.json" })
} finally {
  await browser.close()
}
