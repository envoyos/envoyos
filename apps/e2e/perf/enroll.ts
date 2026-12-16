import { execFileSync } from "node:child_process"
import { dir, launch, project } from "./fixture.ts"
const browser = await launch()
const ctx = await browser.newContext({ ignoreHTTPSErrors: true })
const page = await ctx.newPage()
page.setDefaultTimeout(13000)
const client = await ctx.newCDPSession(page)
await client.send("WebAuthn.enable")
await client.send("WebAuthn.addVirtualAuthenticator", {
  options: {
    protocol: "ctap2",
    transport: "internal",
    hasResidentKey: true,
    hasUserVerification: true,
    isUserVerified: true,
    automaticPresenceSimulation: true
  }
})
try {
  const secret = execFileSync("docker", ["exec", project + "-server-1", "node", "apps/server/dist/Bootstrap.js"], {
    encoding: "utf8"
  }).trim().split("\n").at(-1)
  if (!secret) throw Error("Owner enrollment unavailable")
  await page.goto("https://home.example.test/auth")
  await page.getByRole("button", { name: "More options" }).click()
  await page.getByText("Set up or recover access").click()
  await page.locator("#secret").fill(secret)
  await page.getByLabel("Display name").fill("Casey")
  await page.getByText("Enroll owner", { exact: true }).click()
  await page.locator("#codes").waitFor()
  await page.locator("#continue").click()
  await page.waitForURL("https://home.example.test/")
  await page.goto("https://api.example.test/system/login?destination=console")
  await page.waitForURL("https://console.example.test/**")
  await ctx.storageState({ path: dir + "/session.json" })
} finally {
  await browser.close()
}
