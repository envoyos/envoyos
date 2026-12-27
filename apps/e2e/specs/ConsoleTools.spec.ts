/**
 * Console tools: agents, MCP sessions, models, providers, budgets, webhooks, automations and connections.
 */
import { expect } from "@playwright/test"
import { generateKeyPairSync, sign } from "node:crypto"

import { previewAct } from "../fixtures/ConsolePreview.ts"
import { previewTest } from "../fixtures/Isolation.ts"
import { origins, previewOrigins } from "../fixtures/Origins.ts"
import { apiOAuthJourney, toolsJourney } from "../fixtures/Tools.ts"

// Each test builds its own state, in a preview world, with mocked routes or on a page no other test changes, so the
// file's tests run across workers instead of one after another.
previewTest.describe.configure({ mode: "parallel" })

previewTest("Console manages agents and MCP sessions from their rows", async ({ page }) => {
  await page.goto("/agents?preview=household")
  await page.getByRole("button", { name: "Actions for Research assistant" }).click()
  await page.getByRole("menuitem", { name: "Details" }).click()
  await expect(page.getByRole("dialog").locator("a[href*=\"agent-runs/00000007-0000-4000-8000-000000000001\"]"))
    .toBeVisible()
  await page.keyboard.press("Escape")
  await page.getByRole("button", { name: "New agent" }).click()
  await page.getByRole("button", { name: /Summarize unread mail/ }).click()
  const editor = page.getByRole("dialog")
  // The template suggests one Gmail operation; granting it stays the owner's choice.
  const tool = editor.getByRole("checkbox", { name: /^List Gmail messages/ })
  await expect(tool).not.toBeChecked()
  await expect(editor.getByRole("combobox", { name: "Model" })).toHaveText("Smart, for drafting")
  await tool.click()
  await editor.getByLabel("Most per run").fill("0.012345")
  await editor.getByRole("button", { name: "Create agent" }).click()

  const actions = page.getByRole("button", { name: /Actions for inbox digest/i })
  await actions.click()
  await page.getByRole("menuitem", { name: "Edit agent" }).click()
  await expect(tool).toBeChecked()
  await expect(editor.getByLabel("Most per run")).toHaveValue("0.012345")
  await editor.getByLabel("Name", { exact: true }).fill("Mail summary")
  await editor.getByRole("button", { name: "Save", exact: true }).click()
  const updated = page.getByRole("button", { name: /Actions for mail summary/i })
  await updated.click()
  await page.getByRole("menuitem", { name: "Remove agent" }).click()
  await editor.getByRole("button", { name: "Remove agent" }).click()
  await expect(updated).toHaveCount(0)

  await page.goto("/mcp?preview=household")
  await page.getByRole("button", { name: "Actions for Local editor session" }).click()
  await page.getByRole("menuitem", { name: "Close session" }).click()
  await page.getByRole("button", { name: "Close session", exact: true }).click()
  await expect(page.getByRole("row").filter({ hasText: "Closed" })).toContainText("Local editor")
})

previewTest("Console accepts decimal USD budgets and preserves precision", async ({ page }) => {
  await page.goto(origins.console + "/budgets?preview=household")
  // The household caps all applications at $250 a month; Drive has no budget of its own yet.
  await expect(page.getByRole("table")).toContainText("$250.00")
  await page.getByRole("button", { name: "New budget" }).click()
  await page.getByRole("combobox", { name: "Covers" }).click()
  await page.getByRole("option", { name: "Drive" }).click()
  await page.getByRole("radio", { name: "Daily" }).click()
  await page.getByRole("button", { name: "More options" }).click()
  await page.getByRole("combobox", { name: "Task" }).click()
  await page.getByRole("option", { name: "Drafting" }).click()
  await page.getByLabel("Most per request").fill("0.05")
  const input = page.getByLabel("Amount", { exact: true })
  await input.fill("1000000.000001")
  await page.getByRole("button", { name: "Create budget" }).click()
  await expect(input).toHaveAttribute("aria-invalid", "true")
  await input.fill("12.340001")
  await page.getByRole("button", { name: "Create budget" }).click()
  await expect(page.getByRole("table")).toContainText("of $12.34")
  const menu = page.getByRole("button", { name: "Actions for Drive" })
  await menu.click()
  await page.getByRole("menuitem", { name: "Edit budget" }).click()
  await expect(input).toHaveValue("12.340001")
  await expect(page.getByRole("dialog")).toContainText("each day")
  await expect(page.getByLabel("Most per request")).toHaveValue("0.05")
  await input.fill("10")
  await page.getByRole("button", { name: "Save", exact: true }).click()
  await expect(page.getByRole("table")).toContainText("$10.00")
  await menu.click()
  await page.getByRole("menuitem", { name: "Remove budget" }).click()
  await page.getByRole("button", { name: "Remove budget", exact: true }).click()
  await expect(menu).toHaveCount(0)
  await expect(page.getByRole("table")).toContainText("$250.00")
})

previewTest("Console keeps the key rotation form readable in a narrow provider table", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 740 })
  await page.goto(origins.console + "/providers?preview=household")
  await page.getByRole("button", { name: "Actions for Anthropic" }).click()
  await page.getByRole("menuitem", { name: "Rotate key" }).click()
  const dialog = page.getByRole("dialog")
  const field = dialog.getByLabel("New API key")
  await expect(field).toBeVisible()
  await expect.poll(() => field.evaluate((input) => {
    const bounds = input.closest("[role=\"dialog\"]")!.getBoundingClientRect()
    const rect = input.getBoundingClientRect()
    return rect.left >= bounds.left && rect.right <= bounds.right
  })).toBe(true)
})

previewTest("Console adds a model from the provider's catalog and shows its price", async ({ page }) => {
  await page.goto("/models?preview=household")
  await expect(page.getByRole("columnheader"))
    .toHaveText(["Name", "Model", "Price per 1M tokens", "Used by", "Status", "Actions"])

  const rows = page.getByRole("table").getByRole("row")
  const search = page.getByRole("searchbox", { name: "Search models" })
  await search.fill("classification")
  await expect(rows.filter({ hasText: "claude-sonnet" })).toHaveCount(0)
  await expect(rows.filter({ hasText: "claude-haiku" })).toBeVisible()
  await search.clear()
  await page.getByRole("button", { name: "Display options" }).click()
  const properties = page.getByRole("group", { name: "Display properties" })
  await properties.getByRole("button", { name: "App roles" }).click()
  await page.keyboard.press("Escape")
  await expect(page.getByRole("columnheader", { name: "App roles" })).toBeVisible()

  await page.getByRole("button", { name: "Add model" }).click()
  const dialog = page.getByRole("dialog")
  const model = dialog.getByRole("combobox", { name: "Model" })
  await model.click()
  await page.getByRole("option", { name: /claude-haiku/ }).click()
  await expect(dialog).toContainText("per million tokens")
  await dialog.getByRole("button", { name: "More options" }).click()
  await dialog.getByLabel("Name", { exact: true }).fill("writer")
  await dialog.getByRole("button", { name: "Add model" }).click()
  await expect(dialog).toBeHidden()
  await expect(page.getByRole("region", { name: "Notifications" })).toContainText("writer model saved")
  const row = rows.filter({ hasText: "writer" })
  await expect(row).toContainText("claude-haiku")
  await expect(row).toContainText("Enabled")
})

previewTest("Console builds the assigned search model and switches to it", async ({ page }) => {
  await page.goto(origins.console + "/ai-access?preview=household&app=system")
  await expect(page.getByRole("combobox", { name: "Search embeddings model" })).toContainText("nomic-embed-text")
  await page.getByRole("button", { name: "Search embeddings options" }).click()
  await page.getByRole("button", { name: "Test model" }).click()
  await page.getByRole("dialog").getByRole("button", { name: "Run test" }).click()
  await expect(page.getByRole("dialog").getByRole("status")).toContainText("vectors of 768 numbers")
  await page.keyboard.press("Escape")

  // The recorder treats a document load of /search as Core search, so open the screen inside the app.
  await page.getByRole("navigation", { name: "Console" }).getByRole("button", { name: "Advanced" }).click()
  await page.getByRole("navigation", { name: "Console" }).getByRole("link", { name: "Database" }).click()
  await page.getByRole("navigation", { name: "Database pages" }).getByRole("link", { name: "Search index" }).click()
  const smart = page.getByRole("region", { name: "Smart search" })
  await expect(smart).toContainText("Uses all-minilm")
  await smart.getByRole("button", { name: "Change model…" }).click()
  const dialog = page.getByRole("dialog", { name: "Change search model" })
  await expect(dialog.getByRole("note")).toContainText("goes to the model’s provider")
  await dialog.getByRole("button", { name: "Prepare model" }).click()
  await expect(dialog).toHaveCount(0)
  await expect(smart).toContainText("Preparing nomic-embed-text")

  // The panel stands in for the background embedder, 500 documents a batch.
  for (let batch = 0; batch < 3; batch++) await previewAct(page, "Data", "Embed the next documents")
  const change = smart.getByRole("button", { name: "Switch to it" })
  await expect(change).toBeVisible()
  await expect(smart).toContainText("1,499 of 1,500 documents ready")
  await expect(smart).toContainText("scan-0042.pdf")
  await expect(smart).toContainText("The document has no text to embed.")
  await change.click()
  await expect(change).toHaveCount(0)
  await expect(smart).toContainText("Uses nomic-embed-text")
  await page.getByRole("button", { name: "Models", exact: true }).click()
  await expect(page.getByRole("table", { name: "Search models" })).toContainText("Retiring")
})

previewTest("a webhook's write result stays with that webhook", async ({ page }) => {
  await page.goto(origins.console + "/webhooks?preview=household")
  // Release events has a failed delivery; Repository events is an incoming relay that received three.
  await page.getByRole("link", { name: /Release events/ }).click()
  await expect(page).toHaveURL(/webhooks\/0000000a-0000-4000-8000-000000000002\?/)
  await page.getByRole("button", { name: "Send again" }).click()
  await expect(page.getByRole("status").filter({ hasText: "Sending again" })).toBeVisible()

  await page.goto(
    origins.console + "/webhooks/0000000a-0000-4000-8000-000000000001?preview=household"
  )
  await expect(page.getByText("3 received.")).toBeVisible()
  await expect(page.getByRole("button", { name: "Send again" })).toHaveCount(0)
  await expect(page.locator("main [role=alert]")).toHaveCount(0)
})

previewTest("marks an invalid webhook URL", async ({ page }) => {
  await page.goto(origins.console + "/webhooks?preview=household")
  await page.getByRole("button", { name: "Add webhook" }).click()
  const dialog = page.getByRole("dialog", { name: "Add webhook" })
  const name = dialog.getByRole("textbox", { name: "Name" })

  await dialog.getByRole("button", { name: "Add webhook" }).click()
  await expect(name).toHaveAttribute("aria-invalid", "true")
  await expect(name).toHaveAccessibleDescription("Enter a name of up to 80 characters.")

  await name.fill("Release events")
  await dialog.getByRole("radio", { name: "Send" }).click()
  await dialog.getByRole("combobox", { name: "App", exact: true }).click()
  await page.getByRole("option").first().click()
  const destination = dialog.getByRole("textbox", { name: "Send to" })
  await destination.fill("http://hooks.example.com/releases")
  await dialog.getByRole("textbox", { name: "Events" }).fill("release.published")
  await dialog.getByRole("button", { name: "Create one" }).click()
  await dialog.getByRole("button", { name: "Add webhook" }).click()

  await expect(destination).toHaveAttribute("aria-invalid", "true")
  await expect(destination).toHaveAccessibleDescription("Enter an address starting with https://.")
})

previewTest("an automation reads as a sentence, saves in one step and turns off from its row", async ({ page }) => {
  await page.goto(origins.console + "/automations?preview=household")
  await page.getByRole("button", { name: "New automation" }).click()
  const event = page.getByRole("combobox", { name: "Event" })
  await event.click()
  await page.getByRole("option", { name: "an entry is created" }).click()
  await expect(event).toHaveAttribute("aria-expanded", "false")
  await expect(page.getByRole("combobox", { name: "Application" })).toContainText("Journal")
  await expect(page.getByRole("textbox", { name: "Message" })).toHaveValue("An entry is created in Journal")
  await page.getByRole("button", { name: "Save automation" }).click()

  const saved = page.getByRole("switch", { name: "Notify me when an entry is created in Journal" })
  await expect(saved).toBeChecked()
  await saved.click()
  await expect(saved).not.toBeChecked()
})

previewTest("an automation run waits for the owner, and a check of its rule runs nothing", async ({ page }) => {
  await page.goto(origins.console + "/automations?preview=household")
  await page.getByRole("button", { name: "Approve", exact: true }).click()
  await expect(page.getByText("Queued", { exact: true })).toHaveCount(0)
  await page.getByRole("dialog").getByRole("button", { name: "Approve", exact: true }).click()
  await expect(page.getByText("Queued", { exact: true })).toBeVisible()

  await page.getByRole("button", { name: "Edit Import scanned documents" }).click()
  await page.getByRole("textbox", { name: "Name", exact: true }).fill("Import PDFs")
  await page.getByRole("button", { name: "Check without running" }).click()
  await expect(page.getByText("Checked 5 steps. Nothing ran.")).toBeVisible()
  await page.getByRole("button", { name: "Save automation" }).click()
  await expect(page.getByRole("heading", { name: "Import PDFs" })).toBeVisible()
})

previewTest(
  "Console saves reviewed tool calls and pauses a saved request without live requests",
  async ({ page }) => {
    await page.goto("/executions?preview=household")
    // The household's Google account waits for consent, and a workflow step through it would fail until it is given.
    await previewAct(page, "Connections", "Reauthorize")
    await page.getByRole("button", { name: "New saved request" }).click()
    const dialog = page.getByRole("dialog", { name: "New saved request" })
    await dialog.getByLabel("Name").fill("Inbox review")
    await dialog.getByRole("combobox", { name: "Tool to repeat" }).click()
    await page.getByRole("option").first().click()
    await expect(dialog).toContainText("is:unread")
    await dialog.getByRole("button", { name: "Save", exact: true }).click()
    await expect(dialog).toHaveCount(0)
    const saved = page.locator("[data-slot=settings-row]").filter({ hasText: "Inbox review" })
    await saved.getByRole("button", { name: /^Run now/ }).click()
    await expect(saved).toContainText("Completed")
    await page.setViewportSize({ width: 390, height: 844 })
    const actions = page.getByRole("button", { name: "Actions for Inbox review" })
    await actions.click()
    await page.getByRole("menuitem", { name: "Pause" }).click()
    await expect(saved).toContainText("Paused")
    await actions.click()
    await expect(page.getByRole("menuitem", { name: "Resume" })).toBeVisible()
    await page.getByRole("menuitem", { name: "Delete" }).click()
    const removal = page.getByRole("dialog", { name: "Delete Inbox review?" })
    await removal.getByRole("button", { name: "Delete" }).click()
    await expect(page.getByText("Request deleted")).toBeVisible()
    await expect(page.getByText("Inbox review", { exact: true })).toHaveCount(0)
    await page.goto("/integrations?preview=household")
    await page.getByRole("button", { name: "Actions for tools" }).click()
    await page.getByRole("menuitem", { name: "Signed tools" }).click()
    const field = page.getByLabel("Add a release")
    const host = "https://api.github.com"
    const descriptor = JSON.stringify({
      id: "notes",
      profile: "tools",
      version: 1,
      format: "openapi",
      host,
      document: {
        openapi: "3.1.0",
        servers: [{ url: host }],
        paths: { "/issues": { get: { operationId: "listIssues" } } }
      },
      tools: [{ name: "issues", from: "listIssues", operation: "github.issues.list" }]
    })
    const { publicKey, privateKey } = generateKeyPairSync("ed25519")
    const signed = {
      descriptor,
      publicKey: publicKey.export({ type: "spki", format: "der" }).toString("base64url"),
      signature: sign(null, Buffer.from("envoyos.app.v1\0" + descriptor), privateKey).toString("base64url")
    }
    const stage = page.getByRole("button", { name: "Add for review" })
    await field.fill(JSON.stringify({ ...signed, descriptor: descriptor + " " }))
    await stage.click()
    await expect(page.getByRole("alert").filter({ hasText: "couldn’t be verified" })).toBeVisible()
    await field.fill(JSON.stringify(signed))
    await stage.click()
    const release = page.locator("article").filter({ hasText: "notes version 1" })
    await release.getByRole("button", { name: "Turn on" }).click()
    await expect(release.getByRole("button", { name: "Turn off" })).toBeVisible()
  }
)

previewTest("Console reviews a signed account request against a saved account", async ({ page }) => {
  await page.addInitScript(() => {
    sessionStorage.setItem(
      "envoyos.return.provider",
      Date.now() + 900000 + " /applications/journal#setup=00000101-0000-4000-8000-000000000001"
    )
  })
  await page.goto("/accounts?preview=household&oauth=connected")
  // The household's only Google account waits for consent; the owner just signed in to it again.
  await previewAct(page, "Connections", "Reauthorize")
  await page.getByRole("link", { name: "Continue setup" }).click()

  await expect(page).toHaveURL(/#setup=00000101-0000-4000-8000-000000000001$/)
  await page.getByRole("button", { name: "Review", exact: true }).click()
  const dialog = page.getByRole("dialog", { name: "Give an app access" })
  await dialog.getByRole("combobox", { name: "Account", exact: true }).click()
  await page.getByRole("option").first().click()
  await expect(dialog.getByRole("radio", { name: "Read only" })).toBeChecked()
  await dialog.getByRole("button", { name: "Give access" }).click()
  await expect(dialog).toHaveCount(0)
  await page.getByRole("region", { name: "Accounts" }).getByRole("button", { name: /^Actions for/ }).click()
  await expect(page.getByRole("menuitem", { name: "Remove access" })).toBeVisible()
})

previewTest("Console clears a denied setup request from the address", async ({ page }) => {
  await page.goto("/applications/journal?preview=household#setup=00000101-0000-4000-8000-000000000001")
  await page.getByRole("button", { name: "Deny", exact: true }).click()

  await expect(page).not.toHaveURL(/#setup=/)

  await page.reload()

  await expect(page.getByRole("region", { name: "Accounts" })).toBeVisible()
  await expect(page.getByRole("button", { name: "Deny", exact: true })).toHaveCount(0)
})

previewTest("Console connects imported OAuth accounts without contacting the provider", async ({ page }) => {
  await apiOAuthJourney(page, previewOrigins.console, true)
})

previewTest("Console imports OpenAPI and rehearses scoped reads and writes locally", async ({ page }) => {
  const origin = previewOrigins.console
  await toolsJourney(page, origin, true)
  await page.goto(origin + "/executions?preview=household")
  await page.getByRole("button", { name: "New saved request" }).click()
  const dialog = page.getByRole("dialog", { name: "New saved request" })
  await dialog.getByLabel("Name").fill("Book review")
  for (const [step, operation] of [["Tool to repeat", /add.?book/i], ["Add another step", /search.?books/i]] as const) {
    await dialog.getByRole("combobox", { name: step }).click()
    await page.getByRole("option", { name: operation }).click()
  }
  await dialog.getByRole("button", { name: "Save", exact: true }).click()
  const saved = page.locator("[data-slot=settings-row]").filter({ hasText: "Book review" })
  await saved.getByRole("button", { name: /^Run now/ }).click()
  await expect(saved).toContainText("Waiting for you")
  await page.getByRole("link", { name: /^Review add.?book/i }).click()
  await page.getByRole("button", { name: "Approve", exact: true }).click()
  await expect(page.getByRole("button", { name: "Approve", exact: true })).toHaveCount(0)
  await page.goBack()
  await expect(saved).toContainText("Completed")
  await page.getByRole("button", { name: "Actions for Book review" }).click()
  await page.getByRole("menuitem", { name: "Steps and runs" }).click()
  await expect(page.getByRole("dialog").getByRole("link", { name: /^Step/ })).toHaveCount(2)
})

previewTest("disabling a webhook offers an undo", async ({ page }) => {
  await page.goto(
    origins.console + "/webhooks/0000000a-0000-4000-8000-000000000001?preview=household"
  )
  const power = page.getByRole("switch", { name: "On", exact: true })
  await power.click()

  // The toast sits in the notifications region; the "status" role belongs to its screen reader announcement.
  const toast = page.getByRole("region", { name: "Notifications" }).getByRole("listitem")
    .filter({ hasText: "Webhook turned off" })
  await expect(toast).toBeVisible()
  await expect(power).not.toBeChecked()
  await toast.getByRole("button", { name: "Undo" }).click()

  await expect(page.getByRole("status").filter({ hasText: "Webhook turned on" })).toBeVisible()
  await expect(power).toBeChecked()
})

previewTest("asks before pausing every agent", async ({ page }) => {
  await page.goto(origins.console + "/agents?preview=household")
  const pause = page.getByRole("button", { name: "Pause all agents" })
  await pause.click()

  const confirm = page.getByRole("dialog", { name: "Pause all agents?" })
  await expect(confirm).toBeVisible()
  await confirm.getByRole("button", { name: "Cancel" }).click()
  await expect(confirm).toHaveCount(0)
  // Cancelling wrote nothing: the agents still run and focus is back on the button.
  await expect(pause).toBeFocused()

  await pause.click()
  await confirm.getByRole("button", { name: "Pause agents" }).click()
  await expect(page.getByRole("status").filter({ hasText: "All agents paused" })).toBeVisible()
  await expect(page.getByRole("button", { name: "Resume all agents" })).toBeVisible()
})
