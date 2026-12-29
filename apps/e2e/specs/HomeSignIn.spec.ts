/**
 * Home's sign-in screens: setup, passkeys, recovery, pairing and the session a guest switch leaves.
 */
import { expect } from "@playwright/test"
import { randomUUID } from "node:crypto"

import { previewTest } from "../fixtures/Isolation.ts"
import { origins } from "../fixtures/Origins.ts"
import { policyTest } from "../fixtures/Policy.ts"

// Each test builds its own state, in a preview world, with mocked routes or on a page no other test changes, so the
// file's tests run across workers instead of one after another.
previewTest.describe.configure({ mode: "parallel" })

policyTest("Home preserves codes across failed requests and ignores revoke links", async ({ page }) => {
  await page.route("**/public/owner.json", (route) => route.fulfill({
    json: { setup: "complete", name: null, image: null }
  }))
  await page.route("**/identity/**", (route) => route.fulfill({ status: 503 }))
  await page.goto(origins.home + "/auth?preview=off")
  await page.getByRole("button", { name: "More options" }).click()
  await page.getByText("Join a workspace").click()
  const invitation = page.getByLabel("Invitation code", { exact: true })
  await invitation.fill("test-invitation")
  await page.locator("#claim").click()
  await expect(page.locator("#status")).toContainText("Could not claim")
  await expect(invitation).toHaveValue("test-invitation")
  const back = page.getByRole("button", { name: "Back to sign-in options" })
  await back.click()
  await page.getByText("Recover access").click()
  const recovery = page.getByLabel("Recovery code", { exact: true })
  await expect(recovery).toHaveValue("")
  // Home refuses a malformed recovery code before sending, so this one has the 43-character shape.
  const code = "test-recovery-".padEnd(43, "0")
  await recovery.fill(code)
  await page.locator("[data-mode=recover]").click()
  await expect(page.locator("#status")).toContainText("Couldn’t verify your identity")
  await expect(recovery).toHaveValue(code)
  await back.click()
  await page.getByText("Pair a device").click()
  const pairing = page.locator("#pairing")
  await pairing.fill("ABCD-EF01-2345-6789")
  await page.route("**/identity/inspect", (route) => route.fulfill({
    status: 401,
    json: { _tag: "Unauthorized", requestId: "test" }
  }))
  await page.locator("#inspect").click()
  await expect(page.locator("#status")).toContainText("Sign in as the owner first")
  await expect(pairing).toHaveValue("ABCD-EF01-2345-6789")
  await expect(page.locator("#owner-sign-in")).toBeVisible()
  await page.route("**/identity/inspect", (route) => route.fulfill({
    json: {
      label: "Test",
      resource: null,
      kind: "device",
      app: "alpha",
      actions: ["read"],
      pairUntil: Date.now() + 60000
    }
  }))
  await page.locator("#inspect").click()
  await expect(page.locator("#approve")).toBeVisible()
  await expect(pairing).toHaveValue("")
  await expect(invitation).toHaveValue("")
  await expect(recovery).toHaveValue("")
  await page.goto(origins.home + "/auth?revoke=revoke&id=79efb8ed-cb82-4ff8-b58e-4d74106d3d4d")
  await expect(page.locator("#passkeys")).toBeVisible()
  await expect(page.locator("#review")).toHaveCount(0)
  await expect(page.getByRole("button", { name: "Revoke access" })).toHaveCount(0)
  await expect(page.locator("#status")).toBeEmpty()
})

previewTest("screen previews are linkable and cannot submit live operations", async ({ page, liveRequests }) => {
  const widgets = page.getByRole("region", { name: "Widgets" })
  const journal = page.getByRole("navigation", { name: "Dock" }).getByRole("link", { name: "Journal" })
  const panel = page.getByRole("dialog", { name: "Preview" })

  // A fresh install has no owner yet, so Home sends the browser to first setup.
  await page.goto(origins.home + "/?preview=fresh")
  await expect(page).toHaveURL(origins.home + "/auth")
  await expect(page.getByRole("button", { name: "Next", exact: true })).toBeVisible()

  await page.goto(origins.home + "/?preview=owner")
  await expect(journal).toBeVisible()

  // The desktop starts with no widgets. The owner adds the ones they want.
  await expect(widgets.locator("[data-tile]")).toHaveCount(0)
  await page.keyboard.press("ControlOrMeta+Shift+U")
  await page.getByRole("button", { name: "Add Calendar", exact: true }).click()
  await page.getByRole("button", { name: "Add Summary", exact: true }).click()
  await page.getByRole("button", { name: "Close window", exact: true }).click()
  await expect(widgets).toContainText(/Unread\s*1\s*Approvals\s*0\s*Recent activity\s*1\b/, { useInnerText: true })

  // An offline dashboard keeps the calendar and holds the summary's place with no counts.
  await page.keyboard.press("Control+.")
  await panel.getByRole("button", { name: "Network", exact: true }).click()
  await panel.getByRole("combobox", { name: "Dashboard" }).selectOption("offline")
  await page.reload()
  await expect(page.getByText("Can’t reach your server.")).toBeVisible()
  await expect(widgets.getByRole("button", { name: /^Open Calendar,/ })).toBeVisible()
  await expect(widgets.getByText("Unread", { exact: true })).toBeVisible()
  await expect(widgets).not.toContainText(/Unread\s*\d/, { useInnerText: true })

  await page.keyboard.press("Control+.")
  await panel.getByRole("button", { name: "Network", exact: true }).click()
  await panel.getByRole("combobox", { name: "Dashboard" }).selectOption("normal")
  await expect(widgets).toContainText(/Unread\s*1\s*Approvals\s*0\s*Recent activity\s*1\b/, { useInnerText: true })

  await page.goto(origins.home + "/auth?preview")
  await expect(page.getByText("Manage sign-in")).toBeHidden()
  await expect(page.getByRole("radiogroup", { name: "Theme" })).toHaveCount(0)
  await expect(page.locator("#welcome [name=username]")).toBeVisible()

  // The owner scenario's first recovery code, typed into the real form, ends on new codes.
  await page.getByRole("button", { name: "More options" }).click()
  await page.getByText("Recover access").click()
  await page.getByLabel("Recovery code", { exact: true }).fill("recovery-1-1-".padEnd(43, "0"))
  const recover = page.locator("[data-password=recover]")
  await recover.getByLabel("Username", { exact: true }).fill("alex")
  await recover.getByLabel("New password", { exact: true }).fill("a-new-preview-password")
  await recover.getByLabel("Repeat password", { exact: true }).fill("a-new-preview-password")
  await recover.getByRole("button", { name: "Reset with recovery code" }).click()
  await expect(page.locator("#codes")).not.toBeEmpty()

  liveRequests.allow(
    origins.home + "/public/owner.json",
    "The last step turns preview off and page.route answers the request"
  )
  await page.route("**/public/owner.json", (route) => route.fulfill({
    json: { setup: "complete", name: null, image: null }
  }))
  await page.goto(origins.home + "/auth?preview=off")
  await expect(page.locator("#login")).toBeVisible()
  await expect(page.getByRole("button", { name: /^Preview controls/ })).toHaveCount(0)
})

policyTest(
  "Home opens with the owner's apps, clears them on a guest switch and keeps them out of signed-out history",
  async ({ page }) => {
    let kind: "owner" | "guest" | "signed-out" = "owner"
    // The launch decodes the actor id as a UUID, so a fixture id must be one.
    const actors = { owner: randomUUID(), guest: randomUUID(), "signed-out": randomUUID() }
    await page.route("**/public/owner.json", (route) => route.fulfill({
      json: { setup: "complete", name: null, image: null }
    }))
    const headers = { "access-control-allow-origin": origins.home, "access-control-allow-credentials": "true" }
    const record = {
      version: 1,
      origin: origins.api,
      revision: "test",
      grants: ["home"],
      csrf: "fixture",
      format: { hourCycle: "h23" },
      display: {
        revision: 2,
        values: {
          "home.v2.layout": {
            items: [{ id: "private", name: "Private folder", href: "", folder: true }],
            parents: {},
            names: {},
            cells: {},
            dock: [],
            hidden: []
          }
        }
      }
    }
    await page.route(origins.api + "/system/bootstrap/home", (route) => route.fulfill({
      status: kind === "signed-out" ? 401 : 200,
      headers,
      json: {
        ...record,
        actor: { id: actors[kind], kind, fresh: true },
        ...kind === "owner" && {
          desktop: {
            apps: [{ id: "garden", name: "Garden", host: "garden.example.test" }],
            inbox: [],
            runs: [],
            approvals: [],
            machines: []
          }
        }
      }
    }))
    await page.route(
      origins.api + "/system/home",
      (route) => route.fulfill({ status: 503, headers, json: { _tag: "Unavailable" } })
    )
    await page.goto(origins.home + "/?preview=off")
    const folder = page.getByText("Private folder", { exact: true }).first()
    await expect(folder).toBeVisible()
    // The bootstrap carries the desktop's apps, so they show while the summary's own read fails.
    const app = page.getByRole("link", { name: "Garden", exact: true }).first()
    await expect(app).toBeVisible()
    // The desktop bar and the dock each open Personalization.
    await expect(page.getByRole("button", { name: "Personalization", exact: true }).first()).toBeEnabled()
    kind = "guest"
    await page.evaluate(() => window.dispatchEvent(new Event("visibilitychange")))
    await expect(page.getByRole("heading", { name: "Shared with you" })).toBeVisible()
    await expect(page.getByRole("link")).toHaveCount(0)
    await expect(page.getByRole("button", { name: "Personalization", exact: true })).toHaveCount(0)
    await expect(folder).toHaveCount(0)
    kind = "signed-out"
    await page.goto(origins.home + "/auth")
    await page.goBack()
    await expect(page.getByRole("navigation", { name: "Dock" })).toBeVisible()
    await expect(folder).toHaveCount(0)
  }
)

previewTest("Home signs in with a passkey", async ({ page }) => {
  await page.goto(origins.home + "/auth?preview=owner")
  // The panel's shortcut listens once the preview has started, which the pill shows.
  await expect(page.getByRole("button", { name: /^Preview controls/ })).toBeVisible()
  await page.keyboard.press("Control+.")
  const panel = page.getByRole("dialog", { name: "Preview" })
  await panel.getByRole("button", { name: "Go to", exact: true }).click()
  await panel.getByRole("button", { name: /^Sign in/ }).click()

  await expect(page.locator("#welcome [name=username]")).toBeVisible()
  await page.getByRole("button", { name: "Sign in with passkey" }).click()

  await expect(page).toHaveURL(origins.home + "/")
  await expect(page.getByRole("navigation", { name: "Dock" }).getByRole("link", { name: "Journal" })).toBeVisible()
})

previewTest("gives each sign-in option a heading and a back button", async ({ page }) => {
  await page.goto(origins.home + "/auth?preview=owner")
  await page.getByRole("button", { name: "More options" }).click()
  await page.getByRole("button", { name: /Pair a device/ }).click()

  const heading = page.getByRole("heading", { level: 2, name: "Pair a device" })
  await expect(heading).toBeFocused()
  await page.getByRole("button", { name: "Back to sign-in options" }).click()
  await expect(heading).toBeHidden()
  await expect(page.getByRole("button", { name: /Pair a device/ })).toBeFocused()
})

previewTest("shows setup errors under the field", async ({ page }) => {
  await page.goto(origins.home + "/auth?preview=fresh")
  const name = page.getByRole("textbox", { name: /workspace name/i })
  await name.fill("")
  await page.getByRole("button", { name: "Next", exact: true }).click()

  await expect(name).toHaveAttribute("aria-invalid", "true")
  const described = await name.getAttribute("aria-describedby")
  expect(described).toBeTruthy()
  await expect(page.locator("[id='" + described!.split(" ")[0] + "']")).toHaveText("Enter a name for your workspace.")
})

previewTest("an empty setup shows each field's error and stays on the form", async ({ page }) => {
  await page.goto(origins.home + "/auth?preview=fresh")
  const submit = page.getByRole("button", { name: "Next", exact: true })
  await submit.click()

  const setup = page.locator("#setup-options")
  await expect(setup.getByRole("alert").filter({ hasText: "Enter your username." })).toBeVisible()
  await expect(setup.getByRole("alert").filter({ hasText: "Use at least 8 characters" })).toBeVisible()
  await expect(submit).toBeVisible()
  await expect(page.locator("#backup")).toBeHidden()
})
