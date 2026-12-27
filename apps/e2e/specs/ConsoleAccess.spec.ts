/**
 * Console access: applications, roles, grants, MCP consent, permissions, shares, guests and sessions.
 */
import { expect } from "@playwright/test"

import { openPanel, previewAct } from "../fixtures/ConsolePreview.ts"
import { previewTest } from "../fixtures/Isolation.ts"
import { origins, previewOrigins } from "../fixtures/Origins.ts"
import { policyTest } from "../fixtures/Policy.ts"

// Each test builds its own state, in a preview world, with mocked routes or on a page no other test changes, so the
// file's tests run across workers instead of one after another.
previewTest.describe.configure({ mode: "parallel" })

previewTest("Console limits Google grants to the selected file's permissions", async ({ page }) => {
  await page.goto(origins.console + "/bindings?preview=household")
  // The household's Google account starts out needing consent again, so it offers no grants until reauthorized.
  await previewAct(page, "Connections", "Reauthorize")
  await page.getByRole("button", { name: "Grant access" }).click()
  const dialog = page.getByRole("dialog")
  const select = async (label: string, name: string) => {
    await dialog.getByRole("combobox", { name: label, exact: true }).click()
    await page.getByRole("option", { name, exact: true }).click()
  }

  await select("Application", "Tide")
  await dialog.getByLabel("Slot", { exact: true }).fill("test-files")
  await select("Account", "Personal")
  await select("Target type", "file")
  await dialog.getByRole("button", { name: "Discover" }).click()
  await select("Target", "Personal notes")
  await dialog.getByText("Rename the selected file").click()
  const edit = dialog.getByRole("checkbox", { name: /Rename the selected file/ })
  await expect(edit).toBeChecked()
  await select("Target", "Personal site")
  await expect(edit).toHaveCount(0)
  await expect(dialog.getByText("Read metadata for the bound file")).toBeVisible()
  await select("Target", "Personal notes")
  await expect(edit).not.toBeChecked()

  await dialog.getByText("Read metadata for the bound file").click()
  await dialog.getByRole("switch", { name: "Set expiration" }).click()
  await dialog.getByRole("button", { name: "Choose expiration date" }).click()
  await page.keyboard.press("ArrowRight")
  await page.keyboard.press("Enter")
  await select("Expiration time", "14:30")
  await dialog.getByRole("button", { name: "Save access" }).click()
  await page.getByRole("link", { name: "test-files" }).click()
  await page.getByRole("button", { name: "Edit access" }).click()
  await expect(dialog.getByRole("combobox", { name: "Expiration time" })).toHaveText("14:30")
})

previewTest("Console changes one app task's model without touching the others", async ({ page }) => {
  await page.goto(origins.console + "/ai-access?preview=household&app=tide")
  const drafting = page.getByRole("combobox", { name: "Draft posts and replies model" })
  const classification = page.getByRole("combobox", { name: "Classify mentions model" })
  const saved = page.getByRole("region", { name: "Notifications" })
  await expect(drafting).toContainText("Smart")

  // Every choice saves at once.
  await page.getByRole("button", { name: "Draft posts and replies options" }).click()
  const backup = page.getByRole("combobox", { name: "Draft posts and replies backup" })
  await backup.click()
  await page.getByRole("option", { name: /^Fast/ }).click()
  await expect(backup).toContainText("Fast")
  await expect(page.getByRole("button", { name: "Test model" })).toHaveCount(1)
  await drafting.click()
  await page.getByRole("option", { name: "Off" }).click()
  await expect(saved).toContainText("Draft posts and replies is off")
  await expect(drafting).toHaveText("Off")
  await drafting.click()
  await page.getByRole("option", { name: /^Fast/ }).click()
  await expect(drafting).toContainText("Fast")
  await expect(classification).toContainText("Fast")

  // An installed app declares its tasks in its manifest. The owner adds tasks only to a registered app.
  await expect(page.getByRole("button", { name: "Add a task" })).toHaveCount(0)
  await page.goto(origins.console + "/ai-access?preview=household&app=analytics")
  await page.getByRole("button", { name: "Add a task" }).click()
  const dialog = page.getByRole("dialog", { name: "Add a task" })
  await dialog.getByLabel("Task name").fill("reports")
  await dialog.getByRole("combobox", { name: "Model" }).click()
  await page.getByRole("option", { name: /^Fast/ }).click()
  await dialog.getByRole("button", { name: "Add task" }).click()
  await expect(dialog.getByRole("alert")).toHaveText("The app already has this task.")
  await dialog.getByLabel("Task name").fill("summarize")
  await dialog.getByRole("button", { name: "Add task" }).click()
  await expect(dialog).toBeHidden()
  await expect(page.getByRole("combobox", { name: "Summarize model" })).toContainText("Fast")
  await page.getByRole("button", { name: "Summarize options" }).click()
  await expect(page.getByText("$250.00 a month")).toBeVisible()
})

previewTest("application links survive reload and command search keeps its height", async ({ page }) => {
  await page.goto(origins.console + "/applications?preview=household")
  await page.locator("[data-record]").filter({ hasText: "Tide" }).click()
  await expect(page).toHaveURL(/applications\/tide\?/)
  await page.reload()
  const app = page.getByRole("article")
  // Tide's own events and runs, and none of Drive's.
  const event = app.getByRole("link", { name: "Tide person updated" }).first()
  await expect(event).toBeVisible()
  await expect(app.getByText("Drive thumbnails")).toHaveCount(0)
  await app.getByRole("link", { name: "Resources", exact: true }).click()
  await expect(app.getByText("Tide tags nightly").first()).toBeVisible()
  await app.getByRole("button", { name: "Pause Tide people stats" }).click()
  await app.getByRole("button", { name: "Resume Tide people stats" }).click()
  await app.getByRole("link", { name: "Settings", exact: true }).click()
  await expect(app.getByRole("heading", { name: "Permissions" })).toBeVisible()
  // An installed app's access follows its permissions; a registered app's settings switch its access directly.
  await page.goto(origins.console + "/applications/analytics/settings?preview=household")
  const writes = app.getByRole("switch", { name: "Storage writes" })
  await writes.click()
  await expect(writes).not.toBeChecked()
  await writes.click()
  await expect(writes).toBeChecked()
  await page.goBack()
  await expect(page).toHaveURL(/applications\/tide\/settings\?/)
  await app.getByRole("link", { name: "Resources", exact: true }).click()
  await app.getByRole("button", { name: "Edit limit" }).click()
  const quota = page.getByRole("dialog", { name: "Edit storage limit" })
  await quota.getByRole("textbox").fill("1")
  await quota.getByRole("button", { name: "Save limit" }).click()
  await expect(quota.getByRole("alert")).toContainText("minimum")
  await quota.getByRole("textbox").fill("5.5")
  await quota.getByRole("button", { name: "Save limit" }).click()
  await expect(quota).toBeHidden()
  await expect(app.getByText("of 5.5 GB")).toBeVisible()

  await page.keyboard.press("ControlOrMeta+k")
  const dialog = page.getByRole("dialog", { name: "Search Console", exact: true })
  await expect(dialog).toBeVisible()
  const size = await dialog.boundingBox()
  await dialog.getByRole("textbox").fill("zzzz")
  await expect(dialog.getByRole("status")).toHaveText("No matches for “zzzz”. Try a page name or a run ID.")
  // The list fits its results, so the panel shrinks to the empty message instead of keeping its full height.
  await expect.poll(async () => (await dialog.boundingBox())?.height).toBeLessThan(size!.height)
  await page.keyboard.press("Escape")
  await app.getByRole("link", { name: "Overview", exact: true }).click()
  await event.click()
  await expect(page).toHaveURL(/events\?.*id=00000020-0000-4000-8000-000000000005/)
})

previewTest("MCP preview requires explicit consent and allows revocation", async ({ page }) => {
  await page.goto("/mcp?preview=household")
  await expect(page.getByRole("button", { name: "Copy server URL" })).toBeVisible()
  await page.getByRole("radio", { name: "App catalog" }).click()
  await expect(page.getByText("Tide memory list", { exact: true })).toBeVisible()
  await page.getByRole("radio", { name: "Connections" }).click()

  // The household's desktop client is waiting for consent; the panel opens its request.
  const panel = await openPanel(page, "Go to")
  await panel.getByRole("button", { name: /^MCP consent for EnvoyOS Desktop/ }).click()
  const setup = page.getByRole("form", { name: "Review MCP access" })
  await expect(page).toHaveURL(/authorize=/)
  await expect(page.getByRole("navigation")).toHaveCount(0)
  const allow = setup.getByRole("button", { name: "Allow access" })
  await expect(allow).toBeDisabled()
  const tide = setup.getByRole("region", { name: "Tide", exact: true })
  const client = setup.getByRole("region", { name: "Client", exact: true })
  await expect(client.getByRole("heading", { name: "EnvoyOS Desktop" })).toBeVisible()
  await expect(client).toContainText("envoyos-desktop")
  await expect(client).toContainText("http://127.0.0.1:33418/callback")
  await expect(setup.getByRole("checkbox")).toHaveCount(0)
  const reports = setup.getByText(/Includes reports and a summary prompt/)
  await expect(tide.getByRole("checkbox")).toHaveCount(0)
  await setup.getByRole("button", { name: "Select all", exact: true }).click()
  await expect(setup.getByText(/^40 selected\./)).toBeVisible()
  await expect(setup.locator("header").getByText("14 write tools")).toBeVisible()
  await expect(reports).toBeVisible()
  await setup.getByRole("button", { name: "Clear all" }).click()
  await expect(allow).toBeDisabled()
  await expect(reports).toHaveCount(0)

  await tide.getByRole("button", { name: "Read only" }).click()
  await expect(setup.getByText(/^22 selected\./)).toBeVisible()
  await tide.getByRole("button", { name: /^Tide/ }).click()
  await tide.getByRole("button", { name: "Skills", exact: true }).click()
  await expect(tide.getByRole("checkbox", { name: "Tide cycle (Skill)" })).toBeChecked()
  await tide.getByRole("button", { name: "Clear skills" }).click()
  await expect(setup.getByText(/^19 selected\./)).toBeVisible()
  await tide.getByRole("button", { name: "Select skills" }).click()
  await tide.getByRole("button", { name: "Resources", exact: true }).click()
  await expect(tide.getByRole("checkbox", { name: "Safety (Resource)" })).toBeChecked()
  await tide.getByRole("button", { name: "Prompts", exact: true }).click()
  await expect(tide.getByRole("checkbox", { name: "Draft post (Prompt)" })).toBeChecked()

  const search = setup.getByRole("searchbox", { name: "Search permissions" })
  await search.fill("write")
  await expect(setup.getByText("14 found")).toBeVisible()
  await search.fill("tide.memory_write")
  await search.press("Enter")
  const write = setup.getByRole("checkbox", { name: "Memory write (Write)" })
  await expect(write).not.toBeChecked()
  await setup.getByRole("button", { name: "Details for Memory write" }).click()
  await expect(setup.getByText("tide.memory_write", { exact: true })).toBeVisible()
  await write.click()

  await search.clear()
  await setup.getByRole("button", { name: /^Connected tools/ }).click()
  await setup.getByRole("checkbox", { name: /List Gmail messages/ }).click()
  await expect(reports).toBeVisible()
  await setup.getByRole("button", { name: /^Selected/ }).click()
  await expect(setup.getByText(/^24 selected\./)).toBeVisible()
  await tide.getByRole("button", { name: "Read tools", exact: true }).click()
  await expect(setup.getByRole("checkbox", { name: "Memory list (Read)" })).toBeChecked()
  await tide.getByRole("button", { name: "Write tools", exact: true }).click()
  await expect(setup.getByRole("checkbox", { name: /Cycle start/ })).toHaveCount(0)
  await write.click()
  await expect(setup.getByText("1 write tool", { exact: true })).toHaveCount(0)

  await allow.click()
  await expect(setup).toHaveCount(0)
  await expect(page.getByLabel("Bearer token")).toHaveCount(0)
  await page.getByRole("button", { name: "Actions for EnvoyOS Desktop" }).click()
  await page.getByRole("menuitem", { name: "Revoke client" }).click()
  await page.getByRole("dialog").getByRole("button", { name: "Revoke client" }).click()
  await expect(page.getByRole("button", { name: "Actions for EnvoyOS Desktop" })).toHaveCount(0)
})

previewTest("Console applies reviewed permissions immediately and respects operator locks", async ({ page }) => {
  await page.goto(origins.console + "/applications/journal/settings?preview=household")
  const dialog = page.getByRole("dialog")
  const check = page.getByRole("button", { name: "Check notifications.send" })
  await check.click()
  await dialog.getByRole("button", { name: "Check access" }).click()
  await expect(dialog.getByRole("status")).toContainText("Denied")
  await page.keyboard.press("Escape")
  await page.getByRole("switch", { name: "notifications.send" }).click()
  await page.getByRole("button", { name: "Review changes" }).click()
  await expect(dialog).toContainText("notifications.send")
  await dialog.getByRole("button", { name: "Update permissions" }).click()
  await expect(dialog).toHaveCount(0)
  await expect(page.getByRole("switch", { name: "notifications.send" })).toBeChecked()
  await check.click()
  await dialog.getByRole("button", { name: "Check access" }).click()
  await expect(dialog.getByRole("status")).toContainText(/allow/i)

  await page.goto(origins.console + "/applications/library/settings?preview=household")
  await expect(page.getByText("Locked by operator")).toBeVisible()
  await expect(page.getByRole("button", { name: "Edit name" })).toHaveCount(0)
  await expect(page.getByRole("link", { name: "library.example.com" })).toHaveCount(0)
})

previewTest("Console opens an app's settings tab directly and after a reload", async ({ page }) => {
  await page.goto(origins.console + "/applications/journal/settings?preview=household")
  const tab = page.getByRole("navigation", { name: "Application views" }).getByRole("link", { name: "Settings" })
  await expect(tab).toHaveAttribute("aria-current", "page")
  await expect(page.getByRole("button", { name: "Invite guest" })).toBeVisible()

  await page.reload()
  await expect(tab).toHaveAttribute("aria-current", "page")
  await expect(page.getByRole("button", { name: "Invite guest" })).toBeVisible()
  await expect(page).toHaveURL(/\/applications\/journal\/settings\?/)
})

previewTest("Console reviews the recipient and revokes a share after its last opening", async ({ page }) => {
  await page.goto(origins.console + "/shares?preview=household")
  await page.getByRole("link", { name: "Project notes" }).click()

  const review = page.getByRole("complementary", { name: "Properties" })
  await expect(review).toContainText("Link with passphrase")
  await expect(review).toContainText("Fixed revision")
  await expect(review).toContainText("Limit reached")
  await expect(review.getByRole("link", { name: "Share created" })).toBeVisible()

  await review.getByRole("button", { name: "Revoke share" }).click()
  const dialog = page.getByRole("dialog")
  await expect(dialog).toContainText("preview, comment")
  await expect(dialog).toContainText("ends viewer sessions")
  await dialog.getByRole("button", { name: "Revoke share" }).click()
  await expect(dialog).toHaveCount(0)

  await expect(review).toContainText("Revoked")
  await expect(review.getByRole("button", { name: "Revoke share" })).toHaveCount(0)
})

previewTest("Console reviews guest access, checks the recipient and reduces an active grant", async ({ page }) => {
  const dialog = page.getByRole("dialog")
  await page.goto(origins.console + "/applications/journal/settings?preview=household")
  await page.getByRole("button", { name: "Invite guest" }).click()
  await dialog.getByLabel("Guest name").fill("Sam")
  await dialog.getByLabel("Access preset").selectOption("tester")
  await dialog.getByLabel("Access duration").fill("0")
  await dialog.getByRole("button", { name: "Review invitation" }).click()
  await expect(dialog.getByLabel("Access duration")).toHaveAttribute("aria-invalid", "true")

  await dialog.getByLabel("Access preset").selectOption("contributor")
  await dialog.getByLabel("Workspace ID").fill("family")
  await dialog.getByRole("button", { name: "Review invitation" }).click()
  await expect(dialog).toContainText("notes.write")
  await expect(dialog).toContainText("until revoked")
  await dialog.getByRole("button", { name: "Create invitation" }).click()
  await expect(dialog.getByLabel("Invitation link")).toHaveValue(/\/auth#claim=/)

  await page.goto(origins.console + "/guests?preview=household")
  await page.getByRole("button", { name: "Actions for Demo reviewer" }).click()
  await page.getByRole("menuitem", { name: "Approve invitation" }).click()
  const approve = dialog.getByRole("button", { name: "Approve invitation" })
  const verification = dialog.getByLabel("Guest code")
  await verification.fill("0000-0000")
  await approve.click()
  await expect(verification).toHaveAttribute("aria-invalid", "true")
  // The demo guest's id is 00000002-…-0000000003e8. Case and the hyphen do not matter.
  await verification.fill("000003e8")
  await approve.click()
  await expect(dialog).toHaveCount(0)

  const editor = page.getByRole("button", { name: "Actions for Sam Rivera" })
  await editor.click()
  await page.getByRole("menuitem", { name: "Reduce permissions" }).click()
  const apply = dialog.getByRole("button", { name: "Reduce permissions" })
  await expect(apply).toBeDisabled()
  await dialog.getByRole("checkbox", { name: "notes.write" }).click()
  await apply.click()
  await expect(dialog).toHaveCount(0)
  await editor.click()
  await expect(page.getByRole("menuitem", { name: "Reduce permissions" })).toHaveCount(0)
  await page.getByRole("menuitem", { name: "Revoke invitation" }).click()
  await dialog.getByRole("button", { name: "Revoke invitation" }).click()
  await expect(editor).toHaveCount(0)
})

policyTest("Console separates an outage, a refused grant, an old shell and a signed-out session", async ({ page }) => {
  const origin = origins.console
  let status = 503
  await page.route("**/public/owner.json", (route) => route.fulfill({
    json: { setup: "complete", name: null, image: null }
  }))
  await page.route(origins.api + "/system/bootstrap/console", (route) => route.fulfill({
    status,
    json: { version: 2 },
    headers: { "access-control-allow-origin": origin, "access-control-allow-credentials": "true" }
  }))
  await page.goto(origin + "/?preview=off")
  await expect(page.getByRole("alert")).toContainText("Couldn’t reach")
  await expect(page.getByText("Sign in to Console")).toHaveCount(0)

  status = 429
  await page.getByRole("button", { name: "Retry" }).click()
  await expect(page.getByRole("alert")).toHaveText("Too many requests")

  status = 403
  await page.getByRole("button", { name: "Retry" }).click()
  await expect(page.getByRole("alert")).toHaveText("Owner access required")
  status = 200
  await page.reload()
  await expect(page.getByRole("alert")).toContainText("reload")
  status = 401
  await page.getByRole("button", { name: "Reload" }).click()
  await expect(page.getByRole("link", { name: "Sign in to Console" })).toBeVisible()
})

previewTest("Console installs a catalog app from one button beside its permissions", async ({ page }) => {
  await page.goto(previewOrigins.console + "/applications?preview=fresh")
  const drive = page.getByRole("region", { name: "Drive" })
  await expect(drive).toContainText("Storage objects read")
  // Tide uses Drive in preview, so it has no one-step install.
  await expect(page.getByRole("button", { name: /^Review Tide/ })).toBeVisible()
  await expect(page.getByRole("button", { name: "Install Tide" })).toHaveCount(0)

  await drive.getByRole("button", { name: "Install Drive" }).click()
  await expect(page.getByRole("status").filter({ hasText: "Installed Drive." })).toBeVisible()
  await expect(drive).toHaveCount(0)
  await expect(page.getByRole("button", { name: "Approve and install" })).toHaveCount(0)
})

previewTest("Console confirms a pending connection in the provider's review and revokes one on the app page", async ({
  page
}) => {
  await page.goto(origins.console + "/applications?preview=household")
  // Journal chose Recipes before Recipes was installed, so its review lists Journal's pending request.
  await page.getByRole("button", { name: /^Review Recipes/ }).click()
  const requests = page.getByRole("region", { name: "Other apps that use Recipes" })
  await expect(requests).toContainText("Journal wants to use Recipes")
  await expect(requests).toContainText("Not confirmed")

  await page.getByRole("checkbox", { name: /Let Journal use Recipes/ }).check()
  await page.getByRole("button", { name: "Review permissions" }).click()
  await expect(requests).toContainText("Confirmed")
  await page.getByRole("button", { name: "Approve and install" }).click()
  await expect(page.getByRole("status").filter({ hasText: "Installed Recipes." })).toBeVisible()

  await page.goto(origins.console + "/applications/journal/connections?preview=household")
  const uses = page.getByRole("region", { name: "Uses other apps" })
  await expect(uses.getByRole("listitem").filter({ hasText: "Add a meal" })).toContainText("Allowed")

  const person = uses.getByRole("listitem").filter({ hasText: "Find a person" })
  await person.getByRole("button", { name: /^Revoke Find a person/ }).click()
  await page.getByRole("dialog", { name: "Revoke this connection?" }).getByRole("button", { name: "Revoke" }).click()
  await expect(person).toContainText("Revoked")
  await expect(person.getByRole("button", { name: /^Revoke/ })).toHaveCount(0)
})
