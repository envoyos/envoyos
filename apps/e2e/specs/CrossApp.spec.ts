/**
 * The cross-app journey on a fresh stack running the linked fixtures: the owner reviews Linked Beta's uses of Linked
 * Alpha, Beta links a note and shows its chip, Alpha lists the link, Alpha's events reach Beta, Beta shares text to
 * Alpha through a Home intent, Home's palette finds the note, and a link revoked mid-call refuses the call.
 */
import { type BrowserContext, expect, type Page, test } from "@playwright/test"
import { Option, Redacted } from "effect"
import { randomUUID } from "node:crypto"

import { environment } from "../fixtures/Environment.ts"
import { origins } from "../fixtures/Origins.ts"
import { type PolicyViolations, recordPolicyViolations } from "../fixtures/Policy.ts"
import { finishSetup } from "../fixtures/Setup.ts"

const { bootstrap, linkedApps } = environment

// The stack accepts one bootstrap, so each test builds on the owner and the links the earlier ones leave. The fixture
// stack in CI spends its bootstrap in Identity.spec.ts and runs no linked apps.
test.describe.configure({ mode: "serial" })
test.skip(
  Option.isNone(bootstrap) || !linkedApps,
  "Requires a fresh `pnpm dev --app fixtures/linked/alpha --app fixtures/linked/beta --link-all` stack and its bootstrap"
)

const connections = origins.console + "/applications/linked-beta/connections"
const run = randomUUID().slice(0, 8)
const title = "Trip plan " + run
const renamed = "Lisbon trip " + run
const shared = "Packing list " + run
const held = "Held note " + run

let context: BrowserContext
let policy: PolicyViolations
let alpha: Page
let beta: Page
let note: string

const uses = () => alpha.getByRole("region", { name: "Uses other apps" })
const links = () => beta.getByRole("list", { name: "Links" })
const received = () => beta.getByRole("list", { name: "Events received" })

async function create(name: string, hold = false) {
  const form = beta.locator("#create")
  await form.getByLabel("Title").fill(name)
  if (hold) await form.getByLabel("Hold the call in Linked Alpha for 10 seconds").check()
  await form.getByRole("button", { name: "Create" }).click()
}

async function rename(name: string) {
  const form = alpha.locator("#rename")
  await form.getByLabel("New title").fill(name)
  await form.getByRole("button", { name: "Rename" }).click()
  await expect(alpha.getByRole("status")).toHaveText("Note renamed.")
}

const ready = (page: Page) => expect(page.locator("html[data-ready=true]")).toBeAttached()

// A fixture page signs in on its first visit and attaches its forms once it has loaded its lists.
async function open(page: Page, url: string) {
  await page.goto(url)
  await ready(page)
}

// The fixture pages read their lists once, so a delivery that lands later shows after a reload.
async function reloadUntil(page: Page, check: () => Promise<void>) {
  await expect(async () => {
    await page.reload()
    await ready(page)
    await check()
  }).toPass()
}

test.beforeAll(async ({ browser }) => {
  context = await browser.newContext({ ignoreHTTPSErrors: true })
  policy = await recordPolicyViolations(context)
  policy.allow(
    "report script-src-elem blocked inline",
    "`pnpm dev --app` serves the system sites through Vite, whose React refresh preamble is an inline script"
  )
  // Passkeys stay hidden, so setup takes the password path.
  await context.addInitScript(() => Object.defineProperty(window, "PublicKeyCredential", { value: undefined }))
  alpha = await context.newPage()
  beta = await context.newPage()
})

test.afterEach(() => {
  expect(policy.violations, "A page violated its Content-Security-Policy").toEqual([])
})

test.afterAll(async () => {
  await context?.close()
})

test("the owner sets up the workspace", async () => {
  const setup = origins.home + "/auth?setup"
  const password = randomUUID()

  await alpha.goto(setup + "#setup=" + Redacted.value(Option.getOrThrow(bootstrap)))
  await alpha.getByRole("textbox", { name: "Workspace name", exact: true }).fill("Studio")
  await alpha.locator("#setup-options [name=username]").fill("Casey")
  await alpha.locator("#setup-options [name=password]").fill(password)
  await alpha.locator("#setup-options [name=repeat]").fill(password)
  await alpha.getByLabel("Display name").fill("Casey")
  await alpha.getByRole("button", { name: "Set up workspace", exact: true }).click()
  await expect(alpha.locator("#codes")).not.toBeEmpty()
  await alpha.getByLabel("I saved these codes").check()
  await alpha.locator("#continue").click()
  await finishSetup(alpha)

  await expect(alpha).toHaveURL(origins.home + "/")
})

test("1. Console shows each use Linked Beta declares of Linked Alpha", async () => {
  // `pnpm dev` registers local apps without an install review, so the owner reviews the uses on the app page.
  await alpha.goto(connections)

  await expect(uses().getByText("Create a note in Linked Alpha")).toBeVisible()
  await expect(uses().getByText("Read a note in Linked Alpha")).toBeVisible()
  await expect(uses().getByText("Show titles from Linked Alpha")).toBeVisible()
  await expect(uses().getByText("Create Linked Alpha notes, show them as links and follow their changes.").first())
    .toBeVisible()
  await expect(uses().getByText("Hear about “note updated” from Linked Alpha")).toBeVisible()
})

test("2. each use is granted", async () => {
  // `--link-all` grants them, as the owner's review would. Console shows each grant and offers to revoke it.
  await expect(uses().getByRole("listitem").filter({ hasText: "Allowed" })).toHaveCount(4)
})

test("3. Linked Beta creates a note in Linked Alpha and shows its chip", async () => {
  await open(beta, origins.linkedBeta + "/")
  await create(title)

  await expect(beta.getByRole("status")).toHaveText("Linked a new note.")
  await expect(links().getByRole("listitem").filter({ hasText: "Linked Alpha: " + title })).toBeVisible()
})

test("4. Linked Alpha's backlink panel lists Linked Beta's link", async () => {
  // An app's first sign-in lands on its root, not the page that asked for it, so sign in to Alpha before the chip.
  await open(alpha, origins.linkedAlpha + "/")
  await expect(alpha.locator("#items")).toContainText(title)
  note = await links().getByRole("link", { name: title }).getAttribute("href") ?? ""
  await open(alpha, note)

  expect(note).toMatch(new RegExp("^" + origins.linkedAlpha + "/\\?note="))
  await expect(alpha.locator("[aria-current=true]")).toHaveText(title)
  // Alpha may not search Beta's links, so Core names the source app but keeps the link's title out.
  await expect(alpha.getByRole("list", { name: "Linked from" }).getByRole("listitem")).toHaveText([
    /^\s*in linked-beta$/
  ])
})

test("6. Linked Alpha's note events arrive in Linked Beta", async () => {
  await reloadUntil(beta, () => expect(received()).toContainText("Updated: " + title + ", revision 1"))

  await rename(renamed)

  await reloadUntil(beta, async () => {
    await expect(received()).toContainText("Updated: " + renamed + ", revision 2")
    await expect(links().getByRole("link", { name: renamed })).toBeVisible()
  })
})

test("7. Linked Beta shares text to Linked Alpha through a Home intent", async () => {
  const share = beta.locator("#share")
  await share.getByLabel("Text").fill(shared)
  await share.getByRole("button", { name: "Share through Home" }).click()

  await expect(beta).toHaveURL(new RegExp("^" + origins.home + "/intent/"))
  await expect(beta.getByRole("heading", { level: 1 })).toHaveText("Linked Beta wants to share text")
  await beta.getByRole("list", { name: "Apps" }).getByRole("button", { name: /Save as a note.*Linked Alpha/ }).click()
  await expect(beta.getByRole("heading", { level: 1 })).toHaveText("Sent to Linked Alpha")

  await reloadUntil(alpha, () => expect(alpha.locator("#items")).toContainText(shared))
})

test("8. Home's palette finds the renamed note", async () => {
  await alpha.goto(origins.home + "/")
  await expect(alpha.getByRole("listbox", { name: "Desktop shortcuts" })).toBeVisible()
  await alpha.keyboard.press("ControlOrMeta+k")
  await expect(alpha.getByRole("combobox", { name: "Search apps, records and actions" })).toBeFocused()
  await alpha.keyboard.type(renamed)

  const palette = alpha.getByRole("dialog", { name: "Search Home" })
  await expect(palette.getByRole("option", { name: new RegExp(renamed) }).first()).toBeVisible()
})

test("5a. a link revoked mid-call refuses the call", async () => {
  await Promise.all([open(beta, origins.linkedBeta + "/"), alpha.goto(connections)])
  await uses().getByRole("button", { name: "Actions for Create a note in Linked Alpha" }).click()
  const revoke = alpha.getByRole("menuitem", { name: "Revoke" })
  await expect(revoke).toBeEnabled()

  await create(held, true)
  await expect(beta.getByRole("status")).toHaveText("Creating the note in Linked Alpha…")
  await revoke.click()
  await alpha.getByRole("dialog", { name: "Revoke this connection?" }).getByRole("button", { name: "Revoke" }).click()
  await expect(uses().getByRole("listitem").filter({ hasText: "Create a note in Linked Alpha" })).toContainText(
    "Revoked"
  )

  // Linked Beta waits 15 seconds for Core's answer, and Linked Alpha holds the run for 10 of them.
  await expect(beta.getByRole("status")).toHaveText("No longer allowed. Check the connection in Console.", {
    timeout: 20_000
  })
  await expect(links().getByRole("listitem").filter({ hasText: held })).toHaveCount(0)
})

test("5b. the revoked call's provider run publishes no event", async () => {
  // The held run publishes `note.updated` after its hold, and Core refuses that step. An event Alpha publishes later
  // marks when the held one would have arrived.
  await open(alpha, note)
  await rename(renamed + " again")

  await reloadUntil(beta, () => expect(received()).toContainText("revision 3"))
  await expect(received()).not.toContainText(held)
})
