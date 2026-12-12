import { expect, type Page } from "@playwright/test"

import { origins } from "./Origins.ts"

export async function observeSettings(alpha: Page) {
  const network = await alpha.context().newCDPSession(alpha)
  await network.send("Network.enable")
  const hints: Array<string> = []
  network.on("Network.eventSourceMessageReceived", ({ data }) => hints.push(data))

  const beta = await alpha.context().newPage()
  await Promise.all([alpha.goto(origins.alpha + "/?live"), beta.goto(origins.beta + "/?live")])
  const setting = alpha.locator("#live")
  await expect(setting).toHaveText("UTC")
  await expect(beta.locator("#live")).toHaveText("UTC")

  const offline = (offline: boolean) =>
    network.send("Network.emulateNetworkConditions", {
      offline,
      latency: 0,
      downloadThroughput: -1,
      uploadThroughput: -1
    })

  return {
    async verifyAndDisconnect(winner: string) {
      await expect(setting).toHaveText(winner)
      await expect(setting).toHaveAttribute("data-revision", "1")
      expect(hints.map((hint) => JSON.parse(hint))).toContainEqual({
        app: "alpha",
        name: "settings.updated",
        resource: "settings",
        id: "timezone",
        revision: 1
      })
      await expect(beta.locator("#live")).toHaveText("UTC")
      await beta.close()

      await offline(true)
      await expect(setting).toHaveAttribute("data-status", "disconnected")
    },
    async verifyCatchUp() {
      await offline(false)
      await expect(setting).toHaveAttribute("data-status", "connected")
      await expect(setting).toHaveText("Asia/Tokyo")
      await expect(setting).toHaveAttribute("data-revision", "2")
      await network.detach()
    }
  }
}
