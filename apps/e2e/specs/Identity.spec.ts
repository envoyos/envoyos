/**
 * The owner, device, guest and recovery journeys on a fresh disposable installation, one test per journey.
 */
import { type APIRequestContext, expect, type Page, request as playwrightRequest, test } from "@playwright/test"
import { Option, Redacted } from "effect"
import { randomUUID } from "node:crypto"
import { setTimeout as delay } from "node:timers/promises"

import { access } from "../fixtures/Access.ts"
import { environment } from "../fixtures/Environment.ts"
import { kitJourney } from "../fixtures/Kit.ts"
import { origins } from "../fixtures/Origins.ts"
import { type PolicyViolations, recordPolicyViolations } from "../fixtures/Policy.ts"
import { finishSetup } from "../fixtures/Setup.ts"
import { recipientJourney } from "../fixtures/Sharing.ts"
import { storageJourney } from "../fixtures/Storage.ts"
import { apiOAuthJourney, toolsJourney } from "../fixtures/Tools.ts"
import { workspaceJourney } from "../fixtures/Workspace.ts"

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

// The disposable installation accepts one bootstrap, so enrollment runs first and each later journey builds on the
// owner, device and guest state the earlier ones leave. A failure skips the journeys after it.
test.describe.configure({ mode: "serial" })
test.skip(Option.isNone(bootstrap), "Requires a disposable installation with a one-use bootstrap secret")

const api = origins.api + "/alpha"
const proxy = origins.beta + "/api"
const system = origins.api + "/system"
const item = { id: randomUUID(), message: "Shared only on request" }
const password = randomUUID()
let owner: Page
// Journeys open their own contexts, so they record policy violations themselves.
let ownerPolicy: PolicyViolations | undefined
let guestPolicy: PolicyViolations | undefined
let hiddenPasskeys: { dispose: () => Promise<void> }
let recovery: string
let csrf: string
let write: { headers: Record<string, string>; data: { id: string; message: string } }
let guest: Page
let invite: { id: string; invitation: string }
let verifyRevoked: () => Promise<void>
let fragment: string

async function command(op: string, input: object) {
  const response = await owner.request.post(origins.home + "/identity/" + op, {
    headers: { origin: origins.home },
    data: input
  })
  expect(response.status(), op).toBe(200)
  return response.json()
}

// The guest who claimed the invitation, from the owner's guest list.
async function invitedGuest(): Promise<string> {
  const { items } = await access(owner, "GET", "/guests")

  return items.find((row: { id: string }) => row.id === invite.id).guest
}

function inspect(terminal: APIRequestContext, bearer: string, command: string, options = {}) {
  return terminal.post(origins.home + "/identity/terminal", {
    headers: { authorization: "Bearer " + bearer },
    data: { command, options }
  })
}

test.afterEach(() => {
  expect(ownerPolicy?.violations ?? [], "An owner page violated its Content-Security-Policy").toEqual([])
  expect(guestPolicy?.violations ?? [], "A guest page violated its Content-Security-Policy").toEqual([])
})

test.afterAll(async () => {
  await guest?.context().close()
  await owner?.context().close()
})

test("owner enrollment publishes the workspace name and logo", async ({ browser }) => {
  const context = await browser.newContext({ ignoreHTTPSErrors: true })
  ownerPolicy = await recordPolicyViolations(context)
  ownerPolicy.allow(
    "blocked eval on " + origins.api + "/docs",
    "The bundled API reference probes eval and renders without it, so the API origin keeps eval off"
  )
  const page = await context.newPage()
  owner = page
  hiddenPasskeys = await page.addInitScript(() => {
    Object.defineProperty(window, "PublicKeyCredential", { value: undefined })
  })
  await page.goto(origins.home + "/")
  await expect(page).toHaveURL(origins.home + "/auth?setup")
  await expect(page.locator("#secret")).toBeVisible()
  await page.goto(origins.console + "/")
  const setup = origins.home + "/auth?setup"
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
  await page.getByRole("button", { name: "Next", exact: true }).click()
  await expect(page.locator("#codes")).not.toBeEmpty()
  const profile = await page.request.get(origins.console + "/public/owner.json")
  const { image, ...workspace } = await profile.json()
  expect(workspace).toEqual({ name: "Studio", setup: "complete" })
  // The picture's address carries its version, so a browser keeps it for good.
  expect(image).toMatch(/\/public\/owner\.png\?v=[a-f0-9]{12}$/)
  expect((await page.request.get(image)).headers()["cache-control"]).toBe("public, max-age=31536000")
  const portrait = await page.request.get(origins.console + "/public/owner.png")
  expect(portrait.headers()["content-type"]).toContain("image/png")
  expect((await portrait.body()).readUInt32BE(16)).toBe(256)
  expect(portrait.headers()["cache-control"]).toBe("public, max-age=300")
  const revalidated = await page.request.get(origins.console + "/public/owner.png", {
    headers: { "if-none-match": portrait.headers().etag! }
  })
  expect(revalidated.status()).toBe(304)
  recovery = (await page.locator("#codes").innerText()).split("\n")[0]
  const kept = page.waitForResponse((response) =>
    response.url() === origins.api + "/system/setup/open" && response.request().method() === "POST"
  )
  await page.locator("#continue").click()

  await expect(page).toHaveURL(origins.home + "/setup")
  expect((await kept).status()).toBe(200)
  // Home keeps coming back to the setup until the owner is done with it.
  await page.goto(origins.home + "/")
  await expect(page).toHaveURL(origins.home + "/setup")
  // A slow Home leaves the setup on screen with its closed state, which must not open it again.
  await page.route(origins.home + "/", async (route) => {
    await delay(1000)
    await route.continue()
  }, { times: 1 })
  await finishSetup(page)
  await expect(page.getByRole("navigation", { name: "Dock" })).toBeVisible()
  await expect(page).toHaveURL(origins.home + "/")
})

test("Home saves a new folder to the owner's layout", async () => {
  const page = owner
  await page.goto(origins.home + "/")
  const dock = page.getByRole("navigation", { name: "Dock" })
  await dock.getByRole("button", { name: "Apps" }).click()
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
})

test("the owner signs back in with a password and adds a passkey", async () => {
  const page = owner
  await page.goto(origins.home + "/auth")
  await page.getByRole("button", { name: "More options" }).click()
  await page.getByRole("button", { name: /Manage sign-in/ }).click()
  await page.locator("#logout").click()
  await expect(page.locator("#status")).toHaveText("Signed out.")
  await expect(page.locator("#login")).toBeHidden()
  await page.locator("#welcome [name=username]").fill("casey")
  await page.locator("#welcome [name=password]").fill(password)
  await page.getByRole("button", { name: "Sign in", exact: true }).click()
  await expect(page).toHaveURL(origins.home + "/")

  await hiddenPasskeys.dispose()
  await authenticator(page)
  await page.goto(origins.home + "/auth")
  await page.getByRole("button", { name: "More options" }).click()
  await page.getByRole("button", { name: /Manage sign-in/ }).click()
  const added = page.waitForResponse(origins.home + "/identity/finish")
  await page.getByRole("button", { name: "Add passkey", exact: true }).click()
  expect((await added).status()).toBe(200)

  await page.locator("#logout").click()
  await expect(page.locator("#status")).toHaveText("Signed out.")
})

test("an app sign-in calls back once and each app session answers only its own origin", async () => {
  const page = owner
  const callbacks: Array<string> = []
  page.on("request", (request) => {
    if (request.url().startsWith(api + "/callback?")) callbacks.push(request.url())
  })
  await page.goto(api + "/login")
  await page.locator("#login").click()
  await expect(page).toHaveURL(origins.alpha + "/")
  await expect(page.locator("output")).toHaveAttribute("data-state", "ready")
  await page.goto(proxy + "/login")
  await expect(page).toHaveURL(origins.beta + "/")
  const request = page.request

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
})

test("browser telemetry reports an app error without its message", async () => {
  const page = owner
  await page.goto(origins.alpha + "/")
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
})

test("an app write needs the session's own CSRF token", async () => {
  const request = owner.request
  const other = await request.get(origins.api + "/beta/session", { headers: { origin: origins.beta } })
  const session = await request.get(api + "/session", { headers: { origin: origins.alpha } })
  csrf = (await session.json()).csrf
  const headers = { origin: origins.alpha, "idempotency-key": randomUUID() }

  expect((await request.post(api + "/items", { headers, data: item })).status()).toBe(401)
  expect(
    (await request.post(api + "/items", { headers: { ...headers, "x-csrf": (await other.json()).csrf }, data: item }))
      .status()
  ).toBe(401)
  expect((await request.post(api + "/items", { headers: { ...headers, "x-csrf": csrf }, data: item })).status())
    .toBe(200)
  // The passkey journey signed out, and the app sign-in opened no Console session.
  await request.get(origins.api + "/system/login")
  expect(await access(owner, "GET", "/passkeys")).toHaveLength(1)
})

test("Console shows the workspace profile and refuses equal quiet hours", async () => {
  const request = owner.request
  await request.get(origins.api + "/system/login")
  expect((await request.get(origins.api + "/system/applications")).status()).toBe(200)

  const operator = await owner.context().newPage()
  await operator.goto(origins.console + "/applications")
  await expect(operator.locator("[data-record]").first()).toBeVisible()
  await expect(operator).toHaveTitle("Apps")
  await expect(operator.locator("meta[property=\"og:site_name\"]")).toHaveAttribute("content", "Studio")
  await expect(operator.locator("link[rel=\"icon\"]")).toHaveAttribute("href", /\/public\/owner\.png\?v=/)
  await operator.getByRole("link", { name: "Settings", exact: true }).click()
  await operator.getByRole("navigation", { name: "Settings", exact: true })
    .getByRole("link", { name: "Notifications", exact: true }).click()
  const quiet = operator.getByRole("switch", { name: "Quiet hours" })
  await quiet.click()

  const form = operator.getByRole("dialog")
  await form.getByLabel("Until").click()
  await operator.getByRole("option", { name: "22:00", exact: true }).click()
  await form.getByRole("button", { name: "Save" }).click()
  await expect(form.getByRole("alert")).toContainText("different")
  await form.getByLabel("Until").click()
  await operator.getByRole("option", { name: "08:00", exact: true }).click()
  await form.getByRole("button", { name: "Save" }).click()
  await expect(quiet).toBeChecked()
  await operator.getByRole("button", { name: "Actions for Everything" }).click()
  await operator.getByRole("menuitem", { name: "Reset" }).click()
  await form.getByRole("button", { name: "Reset" }).click()
  await expect(quiet).not.toBeChecked()
  await operator.close()
})

test("Home shows a widget once the owner adds it", async () => {
  const operator = await owner.context().newPage()
  await operator.goto(origins.home)

  const widgets = operator.getByRole("region", { name: "Widgets" })
  await expect(operator.getByRole("listbox", { name: "Desktop shortcuts" })).toBeVisible()
  await operator.keyboard.press("ControlOrMeta+Shift+U")
  await operator.getByRole("button", { name: "Add Summary", exact: true }).click()
  await expect(widgets.getByText("Unread", { exact: true })).toBeVisible()
  await expect(widgets.getByText("Approvals", { exact: true })).toBeVisible()
  await expect(widgets.getByText("Recent activity", { exact: true })).toBeVisible()
  await operator.close()
})

test("a paired device reads its item until the owner revokes it", async () => {
  const page = owner
  const pair = await command("pair", {
    kind: "device",
    app: "alpha",
    label: "Reader",
    actions: ["read"],
    resource: item.id
  })
  await page.goto(origins.home + "/auth")
  await page.getByRole("button", { name: "More options" }).click()
  await page.getByText("Pair a device").click()
  await page.locator("#pairing").fill(pair.code)
  await page.locator("#inspect").click()
  await expect(page.locator("#request")).toContainText(item.id)
  await page.getByRole("button", { name: "Cancel", exact: true }).click()
  await expect(page.locator("#pairing")).toBeFocused()
  await expect(page.locator("#approve")).toBeHidden()

  await page.locator("#pairing").fill(pair.code)
  await page.locator("#inspect").click()
  await page.locator("#approve").click()
  await expect(page.locator("#status")).toHaveText("Device approved.")
  const { token } = await command("poll", { poll: pair.poll })
  const terminal = await playwrightRequest.newContext({ ignoreHTTPSErrors: true })
  expect((await inspect(terminal, token, "jobs")).status()).toBe(401)
  await terminal.dispose()

  const stream = api + "/items/" + item.id + "/stream"
  await page.goto(origins.alpha)
  const reader = await page.evaluateHandle(async ({ url, token }) => {
    const response = await fetch(url, { headers: { authorization: "Bearer " + token } })
    if (!response.ok || !response.body) throw new Error("Stream denied")
    const reader = response.body.getReader()
    const first = await reader.read()
    if (first.done) throw new Error("Stream ended early")
    return reader
  }, { url: stream, token })
  expect(await reader.evaluate(async (open) => (await open.read()).done)).toBe(false)

  await access(owner, "POST", "/" + pair.id, { action: "revoke" })

  expect(await reader.evaluate(async (open) => (await open.read()).done)).toBe(true)
  expect((await owner.request.get(stream, { headers: { authorization: "Bearer " + token } })).status()).toBe(401)
})

test("a paired terminal inspects the workspace until it signs out", async () => {
  const terminal = await playwrightRequest.newContext({ ignoreHTTPSErrors: true })
  const pairing = await terminal.post(origins.home + "/identity/pair", {
    data: { kind: "terminal", app: "system", label: "Test terminal", actions: ["inspect"] }
  })
  const challenge = await pairing.json()
  await command("approve", { code: challenge.code })
  const issued = await terminal.post(origins.home + "/identity/poll", { data: { poll: challenge.poll } })
  const grant = await issued.json()

  const self = await inspect(terminal, grant.token, "whoami")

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
    expect((await inspect(terminal, grant.token, command)).status(), command).toBe(200)
  }
  expect((await inspect(terminal, grant.token, "metrics", { panel: "ai", since: "1h" })).status()).toBe(200)
  // A valid terminal token with an unusable request answers 400, so the CLI keeps its pairing.
  expect((await inspect(terminal, grant.token, "jobs", { app: "disabled-app" })).status()).toBe(400)
  expect((await inspect(terminal, grant.token, "trace", { id: "invalid" })).status()).toBe(400)
  expect((await inspect(terminal, grant.token, "migrate")).status()).toBe(400)
  expect((await inspect(terminal, grant.token, "logout")).status()).toBe(200)
  expect((await inspect(terminal, grant.token, "jobs")).status()).toBe(401)
  await terminal.dispose()
})

test("an agent token creates items but cannot read them", async () => {
  const request = owner.request
  const second = await command("pair", { kind: "agent", app: "alpha", label: "Writer", actions: ["create"] })
  await command("approve", { code: second.code })
  const writer = await command("poll", { poll: second.poll })
  const writerHeaders = { authorization: "Bearer " + writer.token, "idempotency-key": randomUUID() }
  write = { headers: writerHeaders, data: { id: randomUUID(), message: "Authorized once" } }

  expect((await request.post(api + "/items", write)).status()).toBe(200)
  // The writer's token is valid but grants only create, so the read is refused without ending the pairing.
  expect((await request.get(api + "/items/" + item.id, { headers: writerHeaders })).status()).toBe(403)
})

test("an invited guest waits for approval, then opens only the app they joined", async ({ browser }) => {
  const guestContext = await browser.newContext({ ignoreHTTPSErrors: true })
  guestPolicy = await recordPolicyViolations(guestContext)
  guest = await guestContext.newPage()
  invite = await access(owner, "POST", "/invitations", {
    app: "alpha",
    label: "Tester",
    role: "tester",
    days: 7,
    redeemHours: 2
  })
  await authenticator(guest)
  await guest.goto(origins.home + "/auth#claim=" + encodeURIComponent(invite.invitation))
  await expect(guest.locator("#secret")).toHaveValue(invite.invitation)
  expect(new URL(guest.url()).hash).toBe("")
  await guest.getByText("Accept invitation").click()
  await expect(guest.locator("#status")).toContainText(
    /Waiting for the owner to approve you\. Tell them this code: [0-9A-F]{4}-[0-9A-F]{4}\./
  )
  // The guest is signed in to Home but not yet admitted to the app, so its sign-in refuses with 403.
  expect((await guest.request.get(api + "/login")).status()).toBe(403)
  await guest.getByRole("button", { name: "Open Home" }).click()
  await expect(guest.getByText("Nothing is shared with you right now.", { exact: false })).toBeVisible()
  expect((await guest.request.get(system + "/bootstrap/console")).status()).toBe(403)
  // A guest's session stays valid on owner-only routes, so they refuse with 403 instead of signing the guest out.
  expect((await guest.request.get(system + "/home")).status()).toBe(403)
  expect((await guest.request.get(system + "/settings/ui.console")).status()).toBe(403)
  const saveLayout = guest.waitForResponse((response) =>
    response.url() === system + "/settings/ui.home" && response.request().method() === "POST"
  )
  await guest.getByRole("combobox", { name: "Layout" }).click()
  await guest.getByRole("option", { name: "List" }).click()
  expect((await saveLayout).status()).toBe(200)

  await access(owner, "POST", "/" + invite.id, { action: "confirm", guestId: await invitedGuest() })
  await guest.reload()

  await expect(guest.getByRole("combobox", { name: "Layout" })).toHaveText("List")
  await expect(guest.getByRole("link")).toHaveCount(1)
  await guest.getByRole("link", { name: /Alpha/ }).click()
  await expect(guest).toHaveURL(origins.alpha + "/")
  expect((await guest.request.get(api + "/items/" + item.id)).status()).toBe(403)
  expect((await guest.request.get(api + "/demo")).status()).toBe(200)
  // Console's "Reset demo" clears the demo invitation's records through the access route.
  expect(await access(owner, "POST", "/" + invite.id, { action: "reset" })).toEqual({ id: invite.id })
})

test("an admitted guest works in the owner's workspace", async () => {
  verifyRevoked = await workspaceJourney(owner, guest, csrf)
})

test("cancelling the invitation revokes the guest, an offline page included", async () => {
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

  await access(owner, "POST", "/" + invite.id, { action: "cancel" })
  await connectivity(false)

  await expect(offline.getByText("Access revoked")).toBeVisible()
  await expect(view).toHaveCount(0)
  await offline.close()
  await verifyRevoked()
  expect((await guest.request.get(api + "/demo")).status()).toBe(403)
  const revokedHome = await guest.request.get(system + "/bootstrap/home")
  expect(await revokedHome.json()).toMatchObject({ guestApps: [] })
})

test("a former guest opens a private link the owner shares", async () => {
  fragment = await recipientJourney(guest, owner, origins.share, { id: invite.id, guest: await invitedGuest() }, item)
})

test("owners import and run scoped OpenAPI tools", async () => {
  test.skip(
    !environment.toolFixtures,
    "Requires the loopback API"
  )
  const operator = await owner.context().newPage()
  await toolsJourney(operator, origins.console, false)
  await operator.close()
})

test("owners sign in and reconnect an imported OAuth account", async () => {
  test.skip(
    !environment.toolFixtures,
    "Requires the loopback API"
  )
  const operator = await owner.context().newPage()
  await apiOAuthJourney(operator, origins.console, false)
  await operator.close()
})

test("an automation draft survives a failed refresh", async () => {
  const headers = { "access-control-allow-origin": origins.console, "access-control-allow-credentials": "true" }
  const inventory = {
    apps: [{
      id: "journal",
      publisher: "fixture",
      name: "Journal",
      revision: 1,
      grants: [],
      events: [{ name: "entry.created", resource: "entry", version: 1, fields: ["title"] }],
      operations: [],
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
  await page.goto(origins.console + "/automations")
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
  const page = await owner.context().newPage()

  await page.route(
    origins.api + "/system/application-host",
    (route) => route.fulfill({ status: 401, json: { _tag: "Unauthorized" } })
  )
  await page.goto(origins.console + "/settings")

  await expect(page.getByText("Sign in to", { exact: false })).toBeVisible()
  await expect(page.getByText("Couldn’t load host settings", { exact: false })).toHaveCount(0)
  await page.close()
})

test("the Console overview reads each source once", async () => {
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
  await page.goto(origins.console + "/")
  await expect(page.getByRole("region", { name: "Server" }).getByRole("link")).toHaveCount(6)
  // Every card and summary has settled once no skeleton is left.
  await expect(page.getByText(/^Loading /)).toHaveCount(0)

  // Five reads: the bootstrap, which answers the shell's reads, the readings, the workspace summary, recent runs and
  // the setup's open steps.
  // A path read twice means a duplicate atom or an invalidation on load, such as the live stream's registration
  // refresh.
  expect(reads.filter((path, index) => reads.indexOf(path) !== index), reads.join(", ")).toEqual([])
  expect(reads.length, reads.join(", ")).toBeLessThanOrEqual(5)
  await page.close()
})

test("an overview reading that answers 401 signs the owner out", async () => {
  // The overview has no sign-out rule of its own. Only the shared HTTP client's 401 rule can end the session here.
  const page = await owner.context().newPage()

  await page.route(
    origins.api + "/system/overview/trends?**",
    (route) => route.fulfill({ status: 401, json: { _tag: "Unauthorized" } })
  )
  await page.goto(origins.console + "/")

  await expect(page.getByText("Sign in to", { exact: false })).toBeVisible()
  await page.close()
})

test("both fixture apps share one session, the kit controls and uploads", async () => {
  await kitJourney(owner)
})

test("owner storage serves uploads and the links that share them", async () => {
  await storageJourney(owner, api, origins.share)
})

test("recovery invalidates previous sessions, grants and links", async ({ browser }) => {
  const request = owner.request
  const replacement = await browser.newPage({ ignoreHTTPSErrors: true })
  await authenticator(replacement)
  await replacement.goto(origins.home + "/auth")
  await replacement.getByRole("button", { name: "More options" }).click()
  await replacement.getByText("Recover access").click()
  await replacement.getByLabel("Recovery code", { exact: true }).fill(recovery)
  await replacement.getByText("Recover with a new passkey", { exact: true }).click()
  await expect(replacement.locator("#codes")).not.toBeEmpty()

  expect((await request.post(api + "/items", write)).status()).toBe(401)
  expect((await request.get(api + "/session")).status()).toBe(401)
  expect((await request.get(proxy + "/session")).status()).toBe(401)
  expect(
    (await request.post(origins.home + "/identity/begin", {
      headers: { origin: origins.home },
      data: { mode: "recover", secret: recovery }
    })).status()
  ).toBe(401)
  expect(
    (await request.post(origins.share + "/identity/share-redeem", {
      headers: { origin: origins.share },
      data: { fragment }
    })).status()
  ).toBe(404)

  await replacement.locator("#continue").click()
  await expect(replacement).toHaveURL(origins.home + "/")
  const restored = replacement.getByRole("listbox", { name: "Desktop shortcuts" }).getByText("Reading")
  await expect(restored).toBeVisible()
  await replacement.goto(origins.home + "/auth")
  await replacement.getByRole("button", { name: "More options" }).click()
  await replacement.getByRole("button", { name: /Manage sign-in/ }).click()
  await replacement.locator("#logout").click()
  await expect(replacement.locator("#status")).toHaveText("Signed out.")
  await replacement.locator("#login").click()
  await expect(replacement).toHaveURL(origins.home + "/")
  await expect(restored).toBeVisible()
  await replacement.close()
})
