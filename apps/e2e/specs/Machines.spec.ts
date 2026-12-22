import { expect } from "@playwright/test"
import { randomUUID } from "node:crypto"

import { previewTest } from "../fixtures/Isolation.ts"
import { origins } from "../fixtures/Origins.ts"
import { policyTest } from "../fixtures/Policy.ts"

const consoleOrigin = origins.api.replace("api.", "console.")

policyTest("an unknown machine shows a not-found state and keeps the owner signed in", async ({ page }) => {
  const headers = { "access-control-allow-origin": consoleOrigin, "access-control-allow-credentials": "true" }
  const machine = randomUUID()

  await page.route(origins.api + "/**", (route) => {
    const request = route.request()
    const path = new URL(request.url()).pathname

    if (request.method() === "OPTIONS") {
      return route.fulfill({
        status: 204,
        headers: {
          ...headers,
          "access-control-allow-methods": "GET, POST",
          "access-control-allow-headers": request.headers()["access-control-request-headers"] ?? ""
        }
      })
    }
    if (path === "/system/bootstrap/console") {
      return route.fulfill({
        headers,
        json: {
          version: 1,
          origin: origins.api,
          revision: "test",
          grants: ["console"],
          csrf: "fixture",
          actor: { id: randomUUID(), kind: "owner", fresh: true },
          display: { revision: 1, values: {} },
          format: { hourCycle: "h23" }
        }
      })
    }
    if (path === "/system/machines") return route.fulfill({ headers, json: [] })
    // The server answers an unknown machine with 404, never with the 401 that ends the session.
    if (path === "/system/machines/" + machine) {
      return route.fulfill({ status: 404, headers, json: { _tag: "Missing" } })
    }

    return route.fulfill({ status: 503, headers, json: { _tag: "Unavailable" } })
  })

  await page.goto(consoleOrigin + "/machines/" + machine + "?preview=off")
  await expect(page.getByRole("heading", { name: "We couldn’t find this machine" })).toBeVisible()
  await expect(page.getByRole("link", { name: "Back to machines" })).toBeVisible()

  await page.reload()
  await expect(page.getByRole("heading", { name: "We couldn’t find this machine" })).toBeVisible()
  await expect(page.getByText("Sign in to Console")).toHaveCount(0)
})

previewTest("the machine preview shows the same not-found state for an unknown machine", async ({ page }) => {
  await page.goto(consoleOrigin + "/machines/" + randomUUID() + "?preview=household")
  await expect(page.getByRole("heading", { name: "We couldn’t find this machine" })).toBeVisible()

  await page.getByRole("link", { name: "Back to machines" }).click()
  await expect(page.getByRole("link", { name: /vps-primary/ })).toBeVisible()
})
