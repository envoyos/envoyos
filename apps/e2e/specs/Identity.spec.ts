import { expect, type Page, request as playwrightRequest, test } from "@playwright/test"
import { Option, Redacted } from "effect"
import { randomUUID } from "node:crypto"

import { environment } from "../fixtures/Environment.ts"
import { previewTest } from "../fixtures/Isolation.ts"
import { kitJourney } from "../fixtures/Kit.ts"
import { origins } from "../fixtures/Origins.ts"
import { type PolicyViolations, recordPolicyViolations } from "../fixtures/Policy.ts"
import { recipientJourney } from "../fixtures/Sharing.ts"
import { storageJourney } from "../fixtures/Storage.ts"
import { apiOAuthJourney, toolsJourney } from "../fixtures/Tools.ts"
import { workspaceJourney } from "../fixtures/Workspace.ts"

const auth = origins.api.replace("api.", "")
const share = origins.api.replace("api.", "share.")
const { bootstrap } = environment

async function authenticator(page: Page) {
  const client = await page.context().newCDPSession(page)
  await client.send("WebAuthn.enable")
  const { authenticatorId } = await client.send("WebAuthn.addVirtualAuthenticator", {
    options: {
      protocol: "ctap2",
      transport: "internal",
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
      automaticPresenceSimulation: true
    }
  })
  return () => client.send("WebAuthn.removeVirtualAuthenticator", { authenticatorId })
}

test.use({ trace: "off" })
// The disposable installation accepts one bootstrap. Keep its owner session in memory until recovery revokes it.
test.describe.configure({ mode: "serial" })
test.skip(Option.isNone(bootstrap), "Requires a disposable installation with a one-use bootstrap secret")

const api = origins.api + "/alpha"
const proxy = origins.beta + "/api"
let owner: Page
// Journeys open their own contexts, so they record policy violations themselves.
let ownerPolicy: PolicyViolations
let recovery: string
let fragment: string
let write: { headers: Record<string, string>; data: { id: string; message: string } }

test.afterAll(async () => {
  await owner?.context().close()
})

test("owner enrollment and application sessions", async ({ browser }) => {
  const context = await browser.newContext({ ignoreHTTPSErrors: true })
  ownerPolicy = await recordPolicyViolations(context)
  const page = await context.newPage()
  owner = page
  const password = randomUUID()
  const embedded = await page.addInitScript(() => {
    Object.defineProperty(window, "PublicKeyCredential", { value: undefined })
  })
  await page.goto(auth + "/")
  await expect(page).toHaveURL(auth + "/auth?setup")
  await expect(page.locator("#secret")).toBeVisible()
  const profileOrigin = origins.api.replace("api.", "console.")
  await page.goto(profileOrigin + "/")
  const setup = auth + "/auth?setup&destination=console"
  await expect(page).toHaveURL(setup)
  await page.goto(setup + "#setup=" + Redacted.value(Option.getOrThrow(bootstrap)))
  await expect(page.locator("#secret")).toBeHidden()
  await expect(page).toHaveURL(setup)
  await page.getByRole("textbox", { name: "Workspace name", exact: true }).fill("Studio")
  await page.locator("#setup-options [name=username]").fill("Casey")
  await page.locator("#setup-options [name=password]").fill(password)
  await page.locator("#setup-options [name=repeat]").fill(password)
  await page.getByLabel("Display name").fill("Casey")
  await page.getByLabel("Choose workspace logo").setInputFiles("../../packages/ui/brand/icon-180.png")
  await expect(page.locator("#owner-photo")).toHaveValue(/^[a-zA-Z0-9+/=]+$/)
  await page.getByRole("button", { name: "Set up workspace", exact: true }).click()
  await expect(page.locator("#codes")).not.toBeEmpty()
  const profile = await page.request.get(profileOrigin + "/public/owner.json")
  expect(await profile.json()).toEqual({
    name: "Studio",
    image: origins.api.replace("api.", "") + "/public/owner.png",
    setup: "complete"
  })
  const portrait = await page.request.get(profileOrigin + "/public/owner.png")
  expect(portrait.headers()["content-type"]).toContain("image/png")
  expect((await portrait.body()).readUInt32BE(16)).toBe(256)
  expect(portrait.headers()["cache-control"]).toBe("public, max-age=300")
  const revalidated = await page.request.get(profileOrigin + "/public/owner.png", {
    headers: { "if-none-match": portrait.headers().etag! }
  })
  expect(revalidated.status()).toBe(304)
  recovery = (await page.locator("#codes").innerText()).split("\n")[0]
  await page.getByLabel("I saved these codes").check()
  await page.locator("#continue").click()
  await expect(page).toHaveURL(profileOrigin + "/")
  await page.goto(auth + "/")
  const dock = page.getByRole("navigation", { name: "Dock" })
  await dock.getByRole("button", { name: "Applications" }).click()
  await page.getByRole("button", { name: "New folder", exact: true }).click()
  const folder = page.getByRole("dialog", { name: "New folder" })
  await folder.getByLabel("Name").fill("Reading")
  const saved = page.waitForResponse((response) =>
    response.url() === origins.api + "/system/settings/ui.home" && response.request().method() === "POST" &&
    Boolean(response.request().postData()?.includes("Reading"))
  )
  await folder.getByRole("button", { name: "Create" }).click()
  expect((await saved).status()).toBe(200)
  await page.reload()
  await expect(page.getByRole("listbox", { name: "Desktop shortcuts" }).getByText("Reading")).toBeVisible()
  await page.goto(auth + "/auth")
  await page.getByRole("button", { name: "More options" }).click()
  await page.getByRole("button", { name: /Manage owner access/ }).click()
  await page.locator("#logout").click()
  await expect(page.locator("#status")).toHaveText("Signed out.")
  await expect(page.locator("#login")).toBeHidden()
  await page.locator("#welcome [name=username]").fill("casey")
  await page.locator("#welcome [name=password]").fill(password)
  await page.getByRole("button", { name: "Sign in", exact: true }).click()
  await expect(page).toHaveURL(auth + "/")
  await embedded.dispose()
  await authenticator(page)
  await page.goto(auth + "/auth")
  await page.getByRole("button", { name: "More options" }).click()
  await page.getByRole("button", { name: /Manage owner access/ }).click()
  const added = page.waitForResponse(auth + "/identity/finish")
  await page.getByText("Add passkey", { exact: true }).click()
  expect((await added).status()).toBe(200)
  await page.locator("#logout").click()
  await expect(page.locator("#status")).toHaveText("Signed out.")

  const callbacks: Array<string> = []
  page.on("request", (r) => {
    if (r.url().startsWith(api + "/callback?")) callbacks.push(r.url())
  })
  await page.goto(api + "/login")
  await page.locator("#login").click()
  await expect(page).toHaveURL(origins.alpha + "/")
  await expect(page.locator("output")).toHaveAttribute("data-state", "ready")

  const observation = page.waitForResponse((response) =>
    response.url() === api + "/telemetry/browser" && Boolean(response.request().postData()?.includes("TypeError"))
  )
  const marker = randomUUID()

  await page.evaluate((secret) => {
    window.dispatchEvent(new ErrorEvent("error", {
      error: new TypeError(secret),
      message: secret,
      filename: location.origin + "/assets/script.js?secret=" + secret,
      lineno: 1,
      colno: 1
    }))
  }, marker)

  const report = await observation

  expect(report.status()).toBe(200)
  expect(report.request().postData()).not.toContain(marker)

  await page.goto(proxy + "/login")
  await expect(page).toHaveURL(origins.beta + "/")
  const request = context.request
  expect(callbacks).toHaveLength(1)
  expect((await request.get(callbacks[0])).status()).toBe(401)
  expect((await request.get(api + "/login?redirect_uri=https://unregistered.invalid")).status()).toBe(401)
  await page.goto(origins.api + "/beta/login")
  await expect(page).toHaveURL(origins.beta + "/")
  const other = await request.get(origins.api + "/beta/session", { headers: { origin: origins.beta } })
  expect(other.status()).toBe(200)
  const session = await request.get(api + "/session", { headers: { origin: origins.alpha } })
  expect(session.status()).toBe(200)
  expect((await request.get(proxy + "/session")).status()).toBe(200)
  expect((await request.get(api + "/session", { headers: { origin: origins.beta } })).status()).toBe(403)
  expect(ownerPolicy.violations, "An owner page violated its Content-Security-Policy").toEqual([])
})

test("device grants, guest revocation and private links", async ({ browser }) => {
  ownerPolicy.allow(
    "blocked eval on " + origins.api + "/docs",
    "The bundled API reference probes eval and renders without it, so the API origin keeps eval off"
  )
  const page = owner
  const context = page.context()
  const request = context.request
  const other = await request.get(origins.api + "/beta/session", { headers: { origin: origins.beta } })
  const session = await request.get(api + "/session", { headers: { origin: origins.alpha } })
  const { csrf } = await session.json()
  const id = randomUUID()
  const data = { id, message: "Shared only on request" }
  const headers = { origin: origins.alpha, "idempotency-key": randomUUID() }
  expect((await request.post(api + "/items", { headers, data })).status()).toBe(401)
  expect(
    (await request.post(api + "/items", { headers: { ...headers, "x-csrf": (await other.json()).csrf }, data }))
      .status()
  ).toBe(401)
  expect((await request.post(api + "/items", { headers: { ...headers, "x-csrf": csrf }, data })).status()).toBe(
    200
  )

  const command = async (op: string, input: object) => {
    const response = await request.post(auth + "/identity/" + op, { headers: { origin: auth }, data: input })
    expect(response.status(), op).toBe(200)
    return response.json()
  }

  expect(await command("passkeys", {})).toHaveLength(1)
  await request.get(origins.api + "/system/login")
  expect((await request.get(origins.api + "/system/applications")).status()).toBe(200)

  const consoleOrigin = origins.api.replace("api.", "console.")
  const home = origins.api.replace("api.", "")
  const operator = await context.newPage()
  await operator.goto(consoleOrigin + "/applications")
  await expect(operator.locator("[data-record]").first()).toBeVisible()
  await expect(operator).toHaveTitle("Applications")
  await expect(operator.locator("meta[property=\"og:site_name\"]")).toHaveAttribute("content", "Studio")
  await expect(operator.locator("link[rel=\"icon\"]")).toHaveAttribute("href", auth + "/public/owner.png")
  await operator.getByRole("link", { name: "Settings", exact: true }).click()
  await operator.getByRole("link", { name: /^Delivery rules/ }).click()
  await operator.getByRole("button", { name: "Quiet hours" }).click()

  const form = operator.getByRole("dialog")
  await form.getByLabel("Until hour").click()
  await operator.getByRole("option", { name: "22", exact: true }).click()
  await form.getByRole("button", { name: "Set quiet hours" }).click()
  await expect(form.getByRole("alert")).toContainText("different")
  await form.getByLabel("Until hour").click()
  await operator.getByRole("option", { name: "08", exact: true }).click()
  await form.getByRole("button", { name: "Set quiet hours" }).click()
  await expect(operator.getByRole("heading", { name: "All categories for all applications" }))
    .toBeVisible()
  await operator.getByRole("button", { name: "Reset", exact: true }).click()
  await form.getByRole("button", { name: "Restore defaults" }).click()
  await expect(operator.getByRole("heading", { name: "All categories for all applications" }))
    .toHaveCount(0)

  await operator.goto(home)
  const widgets = operator.getByRole("region", { name: "Widgets" })
  await expect(widgets.getByText("Unread", { exact: true })).toBeVisible()
  await expect(widgets.getByText("Approvals", { exact: true })).toBeVisible()
  await expect(widgets.getByText("Recent activity", { exact: true })).toBeVisible()
  await operator.close()

  const pair = await command("pair", { kind: "device", app: "alpha", label: "Reader", actions: ["read"], resource: id })
  await page.goto(auth + "/auth")
  await page.getByRole("button", { name: "More options" }).click()
  await page.getByText("Pair a device").click()
  await page.locator("#pairing").fill(pair.code)
  await page.locator("#inspect").click()
  await expect(page.locator("#request")).toContainText(id)
  await page.getByRole("button", { name: "Cancel", exact: true }).click()
  await expect(page.locator("#pairing")).toBeFocused()
  await expect(page.locator("#approve")).toBeHidden()

  await page.locator("#pairing").fill(pair.code)
  await page.locator("#inspect").click()
  await page.locator("#approve").click()
  await expect(page.locator("#status")).toHaveText("Device approved.")
  const { token } = await command("poll", { poll: pair.poll })
  const terminal = await playwrightRequest.newContext({ ignoreHTTPSErrors: true })
  const inspect = (bearer: string, command: string, options = {}) => terminal.post(auth + "/identity/terminal", {
    headers: { authorization: "Bearer " + bearer },
    data: { command, options }
  })

  expect((await inspect(token, "jobs")).status()).toBe(401)

  const pairing = await terminal.post(auth + "/identity/pair", {
    data: { kind: "terminal", app: "system", label: "Test terminal", actions: ["inspect"] }
  })
  const challenge = await pairing.json()

  await command("approve", { code: challenge.code })
  const issued = await terminal.post(auth + "/identity/poll", { data: { poll: challenge.poll } })
  const grant = await issued.json()

  const self = await inspect(grant.token, "whoami")
  expect(await self.json()).toEqual({
    command: "whoami",
    data: {
      owner: expect.any(String),
      device: expect.any(String),
      label: "Test terminal",
      expires: expect.any(Number),
      actions: ["inspect"]
    }
  })
  for (
    const command of [
      "jobs",
      "providers",
      "models",
      "budgets",
      "usage",
      "agents",
      "agent-runs",
      "mcp",
      "telemetry",
      "storage",
      "workflows",
      "schedules",
      "connections",
      "logs",
      "traces"
    ]
  ) {
    expect((await inspect(grant.token, command)).status(), command).toBe(200)
  }
  expect((await inspect(grant.token, "metrics", { panel: "ai", since: "1h" })).status()).toBe(200)
  // A valid terminal token with an unusable request answers 400, so the CLI keeps its pairing.
  expect((await inspect(grant.token, "jobs", { app: "disabled-app" })).status()).toBe(400)
  expect((await inspect(grant.token, "trace", { id: "invalid" })).status()).toBe(400)
  expect((await inspect(grant.token, "migrate")).status()).toBe(400)
  expect((await inspect(grant.token, "logout")).status()).toBe(200)
  expect((await inspect(grant.token, "jobs")).status()).toBe(401)

  await terminal.dispose()

  const stream = api + "/items/" + id + "/stream"
  await page.goto(origins.alpha)
  const reader = await page.evaluateHandle(async ({ url, token }) => {
    const response = await fetch(url, { headers: { authorization: "Bearer " + token } })
    if (!response.ok || !response.body) throw new Error("Stream denied")
    const reader = response.body.getReader()
    const first = await reader.read()
    if (first.done) throw new Error("Stream ended early")
    return reader
  }, { url: stream, token })
  expect(await reader.evaluate(async (r) => (await r.read()).done)).toBe(false)
  await command("revoke", { id: pair.id })
  expect(await reader.evaluate(async (r) => (await r.read()).done)).toBe(true)
  expect((await request.get(stream, { headers: { authorization: "Bearer " + token } })).status()).toBe(401)

  const second = await command("pair", { kind: "agent", app: "alpha", label: "Writer", actions: ["create"] })
  await command("approve", { code: second.code })
  const writer = await command("poll", { poll: second.poll })
  const writerHeaders = { authorization: "Bearer " + writer.token, "idempotency-key": randomUUID() }
  write = { headers: writerHeaders, data: { id: randomUUID(), message: "Authorized once" } }
  expect((await request.post(api + "/items", write)).status()).toBe(200)
  // The writer's token is valid but grants only create, so the read is refused without ending the pairing.
  expect((await request.get(api + "/items/" + id, { headers: writerHeaders })).status()).toBe(403)

  const guestContext = await browser.newContext({ ignoreHTTPSErrors: true })
  const guestPolicy = await recordPolicyViolations(guestContext)
  const guest = await guestContext.newPage()
  const invite = await command("invite", { app: "alpha", label: "Tester", role: "tester", days: 7, redeemHours: 2 })
  await authenticator(guest)
  await guest.goto(auth + "/auth#claim=" + encodeURIComponent(invite.invitation))
  await expect(guest.locator("#secret")).toHaveValue(invite.invitation)
  expect(new URL(guest.url()).hash).toBe("")
  await guest.getByText("Accept invitation").click()
  await expect(guest.locator("#status")).toContainText(
    /Waiting for the owner to approve you\. Tell them this code: [0-9A-F]{4}-[0-9A-F]{4}\./
  )
  // The guest is signed in to Home but not yet admitted to the app, so its sign-in refuses with 403.
  expect((await guest.request.get(api + "/login")).status()).toBe(403)
  await guest.getByRole("button", { name: "Open Home" }).click()
  await expect(guest.getByText("No active invitations.", { exact: false })).toBeVisible()
  const system = origins.api + "/system"
  expect((await guest.request.get(system + "/bootstrap/console")).status()).toBe(403)
  // A guest's session stays valid on owner-only routes, so they refuse with 403 instead of signing the guest out.
  expect((await guest.request.get(system + "/home")).status()).toBe(403)
  expect((await guest.request.get(system + "/settings/ui.console")).status()).toBe(403)
  const saveLayout = guest.waitForResponse((r) =>
    r.url() === system + "/settings/ui.home" && r.request().method() === "POST"
  )
  await guest.getByRole("combobox", { name: "Layout" }).click()
  await guest.getByRole("option", { name: "List" }).click()
  expect((await saveLayout).status()).toBe(200)

  await command("confirm", { id: invite.id })
  await guest.reload()
  await expect(guest.getByRole("combobox", { name: "Layout" })).toHaveText("List")
  await expect(guest.getByRole("link")).toHaveCount(1)
  await guest.getByRole("link", { name: /Alpha/ }).click()
  await expect(guest).toHaveURL(origins.alpha + "/")
  expect((await guest.request.get(api + "/items/" + id)).status()).toBe(403)
  expect((await guest.request.get(api + "/demo")).status()).toBe(200)
  const verifyRevoked = await workspaceJourney(page, guest, csrf)
  const offline = await guest.context().newPage()
  await offline.goto(origins.alpha + "/?kit")
  const view = offline.getByRole("main")
  await expect(view).toHaveAttribute("data-connection", "connected")

  const network = await guest.context().newCDPSession(offline)
  await network.send("Network.enable")
  const connectivity = (offline: boolean) => network.send("Network.emulateNetworkConditions", {
    offline,
    latency: 0,
    downloadThroughput: -1,
    uploadThroughput: -1
  })
  await connectivity(true)
  await expect(view).toHaveAttribute("data-connection", "disconnected")
  await offline.getByLabel("Account").selectOption("west")
  await expect(offline.getByLabel("Account")).toHaveValue("west")

  await command("cancel", { id: invite.id })
  await connectivity(false)
  await expect(offline.getByText("Access revoked")).toBeVisible()
  await expect(view).toHaveCount(0)
  await offline.close()

  await verifyRevoked()
  expect((await guest.request.get(api + "/demo")).status()).toBe(403)
  const revokedHome = await guest.request.get(system + "/bootstrap/home")
  expect(await revokedHome.json()).toMatchObject({ guestApps: [] })
  const { invitations } = await command("invitations", {})
  const { guestId } = invitations.find((row: { id: string }) => row.id === invite.id)
  fragment = await recipientJourney(guest, share, command, guestId, data)
  expect(ownerPolicy.violations, "An owner page violated its Content-Security-Policy").toEqual([])
  expect(guestPolicy.violations, "A guest page violated its Content-Security-Policy").toEqual([])
})

test("owners import and run scoped OpenAPI tools", async () => {
  test.skip(
    !environment.toolFixtures,
    "Requires the loopback API"
  )
  const operator = await owner.context().newPage()
  await toolsJourney(operator, origins.api.replace("api.", "console."), false)
  await operator.close()
})

test("owners sign in and reconnect an imported OAuth account", async () => {
  test.skip(
    !environment.toolFixtures,
    "Requires the loopback API"
  )
  const operator = await owner.context().newPage()
  await apiOAuthJourney(operator, origins.api.replace("api.", "console."), false)
  await operator.close()
})

test("an automation draft survives a failed refresh", async () => {
  const consoleOrigin = origins.api.replace("api.", "console.")
  const headers = { "access-control-allow-origin": consoleOrigin, "access-control-allow-credentials": "true" }
  const inventory = {
    apps: [{
      id: randomUUID(),
      name: "Journal",
      revision: 1,
      grants: [],
      events: [{ name: "entry.created", resource: "entry", version: 1, fields: ["title"] }],
      jobs: [],
      connections: [],
      collections: [],
      roles: []
    }],
    definitions: [],
    recent: []
  }
  const page = await owner.context().newPage()
  let served = false

  await page.route(origins.api + "/system/automations", (route) => {
    if (route.request().method() !== "GET") return route.fallback()
    if (served) return route.fulfill({ status: 503, headers, json: { _tag: "Unavailable" } })

    served = true
    return route.fulfill({ headers, json: inventory })
  })
  await page.goto(consoleOrigin + "/automations")
  await page.getByRole("button", { name: "New automation" }).click()
  const name = page.getByLabel("Name")
  await name.fill("Draft rule")
  await page.getByRole("button", { name: "Refresh", exact: true }).click()

  await expect(page.getByRole("status").filter({ hasText: "Couldn’t refresh" })).toBeVisible()
  await expect(name).toHaveValue("Draft rule")
  await page.close()
})

test("a raw Console read that answers 401 signs the owner out", async () => {
  // Only the host settings read is refused, and it sits outside the record funnel. The session itself stays valid,
  // so the sign-in screen can only come from the shared HTTP client's 401 rule.
  const consoleOrigin = origins.api.replace("api.", "console.")
  const page = await owner.context().newPage()

  await page.route(
    origins.api + "/system/application-host",
    (route) => route.fulfill({ status: 401, json: { _tag: "Unauthorized" } })
  )
  await page.goto(consoleOrigin + "/settings")

  await expect(page.getByText("Sign in to", { exact: false })).toBeVisible()
  await expect(page.getByText("Couldn’t load host settings", { exact: false })).toHaveCount(0)
  await page.close()
})

test("the Console overview reads each source once", async () => {
  const consoleOrigin = origins.api.replace("api.", "console.")
  const page = await owner.context().newPage()
  const reads: Array<string> = []

  page.on("request", (request) => {
    const url = new URL(request.url())
    // The live stream stays open for the whole session, and browser telemetry posts reports, so neither is a read.
    if (
      url.origin === origins.api && request.method() === "GET" &&
      ["fetch", "xhr"].includes(request.resourceType()) && !url.pathname.endsWith("/live")
    ) {
      reads.push(url.pathname)
    }
  })
  await page.goto(consoleOrigin + "/")
  await expect(page.getByRole("region", { name: "System health" }).getByRole("link")).toHaveCount(2)
  // Every card and summary has settled once no skeleton is left.
  await expect(page.getByText(/^Loading /)).toHaveCount(0)

  // Three reads: the bootstrap, which answers the shell's reads, the readings and the workspace summary. A path read
  // twice means a duplicate atom or an invalidation on load, such as the live stream's registration refresh.
  expect(reads.filter((path, index) => reads.indexOf(path) !== index), reads.join(", ")).toEqual([])
  expect(reads.length, reads.join(", ")).toBeLessThanOrEqual(3)
  await page.close()
})

test("an overview reading that answers 401 signs the owner out", async () => {
  // The overview has no sign-out rule of its own. Only the shared HTTP client's 401 rule can end the session here.
  const consoleOrigin = origins.api.replace("api.", "console.")
  const page = await owner.context().newPage()

  await page.route(
    origins.api + "/system/telemetry/readings?**",
    (route) => route.fulfill({ status: 401, json: { _tag: "Unauthorized" } })
  )
  await page.goto(consoleOrigin + "/")

  await expect(page.getByText("Sign in to", { exact: false })).toBeVisible()
  await page.close()
})

test("owner storage and recovery invalidate previous sessions, grants and links", async ({ browser }) => {
  const request = owner.request
  await kitJourney(owner)
  await storageJourney(owner, api, auth, share)

  const replacement = await browser.newPage({ ignoreHTTPSErrors: true })
  await authenticator(replacement)
  await replacement.goto(auth + "/auth")
  await replacement.getByRole("button", { name: "More options" }).click()
  await replacement.getByText("Recover access").click()
  await replacement.getByLabel("Recovery code", { exact: true }).fill(recovery)
  await replacement.getByText("Recover with a new passkey", { exact: true }).click()
  await expect(replacement.locator("#codes")).not.toBeEmpty()
  expect((await request.post(api + "/items", write)).status()).toBe(401)
  expect((await request.get(api + "/session")).status()).toBe(401)
  expect((await request.get(proxy + "/session")).status()).toBe(401)
  expect(
    (await request.post(auth + "/identity/begin", {
      headers: { origin: auth },
      data: { mode: "recover", secret: recovery }
    })).status()
  ).toBe(401)
  expect(
    (await request.post(share + "/identity/share-redeem", { headers: { origin: share }, data: { fragment } })).status()
  ).toBe(404)
  await replacement.getByLabel("I saved these codes").check()
  await replacement.locator("#continue").click()
  await expect(replacement).toHaveURL(auth + "/")
  const restored = replacement.getByRole("listbox", { name: "Desktop shortcuts" }).getByText("Reading")
  await expect(restored).toBeVisible()
  await replacement.goto(auth + "/auth")
  await replacement.getByRole("button", { name: "More options" }).click()
  await replacement.getByRole("button", { name: /Manage owner access/ }).click()
  await replacement.locator("#logout").click()
  await expect(replacement.locator("#status")).toHaveText("Signed out.")
  await replacement.locator("#login").click()
  await expect(replacement).toHaveURL(auth + "/")
  await expect(restored).toBeVisible()
  await replacement.close()
})

previewTest("Home signs in with a passkey", async ({ page }) => {
  await page.goto(auth + "/auth?preview=owner")
  // The panel's shortcut listens once the preview has started, which the pill shows.
  await expect(page.getByRole("button", { name: /^Preview controls/ })).toBeVisible()
  await page.keyboard.press("Control+.")
  const panel = page.getByRole("dialog", { name: "Preview" })
  await panel.getByRole("button", { name: "Go to", exact: true }).click()
  await panel.getByRole("button", { name: /^Sign in/ }).click()

  await expect(page.locator("#welcome [name=username]")).toBeVisible()
  await page.getByRole("button", { name: "Sign in with passkey" }).click()

  await expect(page).toHaveURL(auth + "/")
  await expect(page.getByRole("navigation", { name: "Dock" }).getByRole("link", { name: "Journal" })).toBeVisible()
})

previewTest("gives each sign-in option a heading and a back button", async ({ page }) => {
  await page.goto(auth + "/auth?preview=owner")
  await page.getByRole("button", { name: "More options" }).click()
  await page.getByRole("button", { name: /Pair a device/ }).click()

  const heading = page.getByRole("heading", { level: 2, name: "Pair a device" })
  await expect(heading).toBeFocused()
  await page.getByRole("button", { name: "Back to sign-in options" }).click()
  await expect(heading).toBeHidden()
  await expect(page.getByRole("button", { name: /Pair a device/ })).toBeFocused()
})

previewTest("shows setup errors under the field", async ({ page }) => {
  await page.goto(auth + "/auth?preview=fresh")
  const name = page.getByRole("textbox", { name: /workspace name/i })
  await name.fill("")
  await page.getByRole("button", { name: "Set up workspace", exact: true }).click()

  await expect(name).toHaveAttribute("aria-invalid", "true")
  const described = await name.getAttribute("aria-describedby")
  expect(described).toBeTruthy()
  await expect(page.locator("[id='" + described!.split(" ")[0] + "']")).toHaveText("Enter a name for your workspace.")
})

previewTest("an empty setup shows each field's error and stays on the form", async ({ page }) => {
  await page.goto(auth + "/auth?preview=fresh")
  const submit = page.getByRole("button", { name: "Set up workspace", exact: true })
  await submit.click()

  const setup = page.locator("#setup-options")
  await expect(setup.getByRole("alert").filter({ hasText: "Enter your username." })).toBeVisible()
  await expect(setup.getByRole("alert").filter({ hasText: "Use at least 12 characters" })).toBeVisible()
  await expect(submit).toBeVisible()
  await expect(page.locator("#backup")).toBeHidden()
})
