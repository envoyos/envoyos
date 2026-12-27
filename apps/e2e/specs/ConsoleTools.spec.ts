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
  await page.getByRole("menuitem", { name: "Recent runs" }).click()
  await expect(page.getByRole("dialog").locator("a[href*=\"agent-runs/00000007-0000-4000-8000-000000000001\"]"))
    .toBeVisible()
  await page.keyboard.press("Escape")
  await page.getByRole("button", { name: "New agent" }).click()
  await page.getByRole("button", { name: /Summarize unread mail/ }).click()
  const editor = page.getByRole("dialog")
  // The template suggests one Gmail operation; granting it stays the owner's choice.
  const tool = editor.getByRole("checkbox", { name: /^List Gmail messages/ })
  await expect(tool).not.toBeChecked()
  await editor.getByRole("combobox", { name: "Model role" }).click()
  await page.getByRole("option", { name: /Drafting/ }).click()
  await tool.click()
  await editor.getByLabel("Spend (USD)").fill("0.012345")
  await editor.getByRole("button", { name: "Create agent" }).click()

  const actions = page.getByRole("button", { name: /Actions for inbox-digest/i })
  await actions.click()
  await page.getByRole("menuitem", { name: "Edit agent" }).click()
  await expect(tool).toBeChecked()
  await expect(editor.getByLabel("Spend (USD)")).toHaveValue("0.012345")
  await editor.getByLabel("Agent name").fill("mail-summary")
  await editor.getByRole("button", { name: "Save changes" }).click()
  const updated = page.getByRole("button", { name: /Actions for mail-summary/i })
  await updated.click()
  await page.getByRole("menuitem", { name: "Revoke agent" }).click()
  await editor.getByRole("button", { name: "Revoke agent" }).click()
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
  await page.getByRole("combobox", { name: "Application" }).click()
  await page.getByRole("option", { name: "Drive" }).click()
  await page.getByRole("combobox", { name: "Period" }).click()
  await page.getByRole("option", { name: "day" }).click()
  await page.getByRole("combobox", { name: "Role" }).click()
  await page.getByRole("option", { name: "Drafting" }).click()
  await page.getByText("Advanced limits", { exact: true }).click()
  await page.getByLabel("Per request (USD)").fill("0.05")
  const input = page.getByLabel("Limit (USD)", { exact: true })
  await input.fill("1000000.000001")
  await expect(input).toHaveAttribute("aria-invalid", "true")
  await input.fill("12.340001")
  await page.getByRole("button", { name: "Save budget" }).click()
  await expect(page.getByRole("table")).toContainText("$12.340001")
  const menu = page.getByRole("button", { name: "Actions for Drive" })
  await menu.click()
  await page.getByRole("menuitem", { name: "Edit budget" }).click()
  await expect(input).toHaveValue("12.340001")
  await expect(page.getByRole("combobox", { name: "Period" })).toHaveText("day")
  await expect(page.getByRole("combobox", { name: "Role" })).toHaveText("Drafting")
  await expect(page.getByLabel("Per request (USD)")).toHaveValue("0.05")
  await input.fill("10")
  await page.getByRole("button", { name: "Save budget" }).click()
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

previewTest(
  "Console selects models from the connection catalog and saves without pricing fields",
  async ({ page }) => {
    await page.goto("/models?preview=household")
    await expect(page.getByRole("columnheader")).toHaveText(["Name", "Status", "Provider", "Model", "Actions"])

    const search = page.getByRole("searchbox", { name: "Search profiles" })
    await search.fill("classification")
    await expect(page.getByRole("row").filter({ hasText: "tide-draft" })).toHaveCount(0)
    await expect(page.getByRole("row").filter({ hasText: "tide-small" })).toBeVisible()
    await search.clear()
    await page.getByRole("button", { name: "Display options" }).click()
    const properties = page.getByRole("group", { name: "Display properties" })
    await properties.getByRole("button", { name: "App roles" }).click()
    await page.keyboard.press("Escape")
    await expect(page.getByRole("columnheader", { name: "App roles" })).toBeVisible()

    await page.getByRole("button", { name: "Add profile" }).click()
    const dialog = page.getByRole("dialog")
    await dialog.getByLabel("Profile name").fill("writer")
    await dialog.getByRole("combobox", { name: "Provider connection" }).click()
    await page.getByRole("option", { name: /^Anthropic/ }).click()
    const model = dialog.getByRole("combobox", { name: "Model ID" })
    await expect(model).toContainText("claude-sonnet")
    await model.click()
    await page.getByRole("option", { name: /claude-haiku/ }).click()
    await expect(dialog.getByLabel("Context", { exact: true })).toHaveCount(1)
    await expect(dialog.locator("select, datalist, [name=input], [name=output], [name=cached]")).toHaveCount(0)
    await dialog.getByRole("button", { name: "Save profile" }).click()
    await expect(dialog).toBeHidden()
    await expect(page.getByRole("region", { name: "Notifications" })).toContainText("Profile saved")
    const row = page.getByRole("row").filter({ hasText: "writer" })
    await expect(row).toContainText("claude-haiku")
    await expect(row).toContainText("Enabled")
  }
)

previewTest("Console builds the assigned search model and switches to it", async ({ page }) => {
  await page.goto(origins.console + "/ai-access?preview=household&app=system")
  await expect(page.getByRole("heading", { name: "Search embeddings" })).toBeVisible()
  await expect(page.getByLabel("search-embedding profile")).toContainText("search-embeddings")
  await page.getByRole("button", { name: "Test model" }).last().click()
  await page.getByRole("dialog").getByRole("button", { name: "Run test" }).click()
  await expect(page.getByRole("dialog").getByRole("status")).toContainText("768-dimension vectors")
  await page.keyboard.press("Escape")

  // The recorder treats a document load of /search as Core search, so open the screen inside the app.
  await page.getByRole("navigation", { name: "Console" }).getByRole("link", { name: "Data" }).click()
  await page.getByRole("navigation", { name: "Data pages" }).getByRole("link", { name: "Search index" }).click()
  const semantic = page.locator("section").filter({ has: page.getByRole("heading", { name: "Semantic search" }) })
    .last()
  await expect(semantic).toContainText("all-minilm")
  await expect(page.getByRole("note")).toContainText("sent to the assigned model’s provider")
  await page.getByRole("button", { name: "Use the assigned model" }).click()
  await expect(semantic).toContainText("Building")

  // The panel stands in for the background embedder, 500 documents a batch.
  for (let batch = 0; batch < 3; batch++) await previewAct(page, "Data", "Embed the next documents")
  const change = page.getByRole("button", { name: "Switch to new model" })
  await expect(change).toBeVisible()
  await expect(page.getByText("1,499 of 1,500 documents embedded").first()).toBeVisible()
  await expect(page.getByText("drive/file/scan-0042.pdf")).toBeVisible()
  await expect(page.getByText("The document has no text to embed.")).toBeVisible()
  await change.click()
  await expect(change).toHaveCount(0)
  await expect(semantic).toContainText("nomic-embed-text")
  await expect(page.getByText("Retiring")).toBeVisible()
})

previewTest("a webhook's write result stays with that webhook", async ({ page }) => {
  await page.goto(origins.console + "/webhooks?preview=household")
  // Release events has a failed delivery; Repository events is an incoming relay that received three.
  await page.getByRole("link", { name: /Release events/ }).click()
  await expect(page).toHaveURL(/webhooks\/0000000a-0000-4000-8000-000000000002\?/)
  await page.getByRole("button", { name: "Retry delivery" }).click()
  await expect(page.getByRole("status").filter({ hasText: "Delivery retry requested" })).toBeVisible()

  await page.goto(
    origins.console + "/webhooks/0000000a-0000-4000-8000-000000000001?preview=household"
  )
  await expect(page.getByText("3 received.")).toBeVisible()
  await expect(page.getByRole("button", { name: "Retry delivery" })).toHaveCount(0)
  await expect(page.locator("main [role=alert]")).toHaveCount(0)
})

previewTest("marks an invalid webhook URL", async ({ page }) => {
  await page.goto(origins.console + "/webhooks?preview=household")
  await page.getByRole("button", { name: "Add webhook" }).click()
  const dialog = page.getByRole("dialog", { name: "Add webhook" })
  const name = dialog.getByRole("textbox", { name: "Name" })

  await dialog.getByRole("button", { name: "Create webhook" }).click()
  await expect(name).toHaveAttribute("aria-invalid", "true")
  await expect(name).toHaveAccessibleDescription("Enter a name of up to 80 characters.")

  await name.fill("Release events")
  await dialog.getByRole("combobox", { name: "Direction" }).click()
  await page.getByRole("option", { name: "outgoing" }).click()
  await dialog.getByRole("combobox", { name: "Application" }).click()
  await page.getByRole("option").first().click()
  const destination = dialog.getByRole("textbox", { name: "Destination" })
  await destination.fill("http://hooks.example.com/releases")
  await dialog.getByRole("textbox", { name: "Events" }).fill("release.published")
  await dialog.getByLabel("Signing key").fill("whsec_" + Buffer.alloc(32, 1).toString("base64"))
  await dialog.getByRole("button", { name: "Create webhook" }).click()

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
    await page.getByRole("button", { name: "New request" }).click()
    const dialog = page.getByRole("dialog", { name: "Save request" })
    await dialog.getByLabel("Request name").fill("Inbox review")
    await dialog.getByRole("combobox", { name: "Add a step" }).click()
    await page.getByRole("option").first().click()
    await expect(dialog).toContainText("is:unread")
    const save = dialog.getByRole("button", { name: "Save request" })
    await save.click()
    await expect(dialog.getByText("Allow these calls to run in the background to save the request.")).toBeVisible()
    await dialog.getByRole("checkbox").click()
    await save.click()
    await expect(dialog).toHaveCount(0)
    await page.getByText("Inbox review", { exact: true }).click()
    await page.getByRole("button", { name: "Run now" }).click()
    await expect(page.locator("details").filter({ hasText: "Inbox review" })).toContainText("Completed")
    await page.setViewportSize({ width: 390, height: 844 })
    await page.getByRole("button", { name: "Pause", exact: true }).click()
    await expect(page.getByRole("button", { name: "Enable", exact: true })).toBeVisible()
    await page.getByRole("button", { name: "Delete", exact: true }).click()
    const removal = page.getByRole("dialog", { name: "Delete Inbox review?" })
    await removal.getByRole("button", { name: "Delete request" }).click()
    await expect(page.getByText("Request deleted")).toBeVisible()
    await expect(page.getByText("Inbox review", { exact: true })).toHaveCount(0)
    await page.goto("/integrations?preview=household")
    await page.getByText("Tool releases", { exact: false }).first().click()
    const field = page.getByLabel("Signed release (JSON)")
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
    const stage = page.getByRole("button", { name: "Import for review" })
    await field.fill(JSON.stringify({ ...signed, descriptor: descriptor + " " }))
    await stage.click()
    await expect(page.getByRole("alert").filter({ hasText: /signature/ })).toBeVisible()
    await field.fill(JSON.stringify(signed))
    await stage.click()
    const release = page.locator("article").filter({ hasText: "notes v1" })
    await release.getByRole("button", { name: "Activate release" }).click()
    await expect(release).toContainText("Active")
  }
)

previewTest("Console reviews a signed account request against a saved account", async ({ page }) => {
  await page.addInitScript(() => {
    sessionStorage.setItem(
      "envoyos.setup.provider",
      Date.now() + 900000 + " /applications/journal#setup=00000101-0000-4000-8000-000000000001"
    )
  })
  await page.goto("/accounts?preview=household&oauth=connected")
  // The household's only Google account waits for consent; the owner just signed in to it again.
  await previewAct(page, "Connections", "Reauthorize")
  await page.getByRole("link", { name: "Continue setup" }).click()

  await expect(page).toHaveURL(/#setup=00000101-0000-4000-8000-000000000001$/)
  await page.getByRole("button", { name: "Review request" }).click()
  const dialog = page.getByRole("dialog", { name: "Grant app access" })
  await dialog.getByRole("combobox", { name: "Account", exact: true }).click()
  await page.getByRole("option").first().click()
  await dialog.getByRole("button", { name: "Discover", exact: true }).click()
  await dialog.getByRole("combobox", { name: "Target", exact: true }).click()
  await page.getByRole("option").first().click()
  await expect(dialog.getByRole("checkbox").first()).toBeChecked()
  await dialog.getByRole("button", { name: "Save access" }).click()
  await expect(dialog).toHaveCount(0)
  await expect(page.getByRole("button", { name: "Unlink" })).toBeVisible()
})

previewTest("Console clears a denied setup request from the address", async ({ page }) => {
  await page.goto("/applications/journal?preview=household#setup=00000101-0000-4000-8000-000000000001")
  await page.getByRole("button", { name: "Deny request" }).click()

  await expect(page).not.toHaveURL(/#setup=/)

  await page.reload()

  await expect(page.getByRole("region", { name: "Accounts" })).toBeVisible()
  await expect(page.getByRole("button", { name: "Deny request" })).toHaveCount(0)
})

previewTest("Console connects imported OAuth accounts without contacting the provider", async ({ page }) => {
  await apiOAuthJourney(page, previewOrigins.console, true)
})

previewTest("Console imports OpenAPI and rehearses scoped reads and writes locally", async ({ page }) => {
  const origin = previewOrigins.console
  await toolsJourney(page, origin, true)
  const back = page.getByRole("button", { name: "Back", exact: true })
  await back.click()
  await page.getByRole("button", { name: "New request" }).click()
  const dialog = page.getByRole("dialog", { name: "Save request" })
  await dialog.getByLabel("Request name").fill("Book review")
  for (const operation of [/add.?book/i, /search.?books/i]) {
    await dialog.getByRole("combobox", { name: "Add a step" }).click()
    await page.getByRole("option", { name: operation }).click()
  }
  await dialog.getByRole("checkbox").click()
  await dialog.getByRole("button", { name: "Save request" }).click()
  await page.getByText("Book review", { exact: true }).click()
  const flow = page.locator("details").filter({ hasText: "Book review" })
  await flow.getByRole("button", { name: "Run now" }).click()
  await expect(flow).toContainText("Pending")
  await expect(flow.locator("code")).toHaveCount(1)
  await page.getByText("Book review", { exact: true }).click()
  const pending = page.getByRole("row").filter({ hasText: "Pending" }).filter({ hasText: "workflow" })
  await pending.getByRole("link", { name: /add.?book/i }).click()
  await page.getByRole("button", { name: "Inspect request" }).click()
  await page.getByRole("button", { name: "Approve", exact: true }).click()
  await expect(page.getByRole("button", { name: "Approve", exact: true })).toHaveCount(0)
  await back.click()
  await expect(flow.locator("summary")).toContainText("Completed")
  await expect(flow.locator("code")).toHaveCount(2)
})

previewTest("disabling a webhook offers an undo", async ({ page }) => {
  await page.goto(
    origins.console + "/webhooks/0000000a-0000-4000-8000-000000000001?preview=household"
  )
  await page.getByRole("button", { name: "Disable webhook" }).click()

  // The toast sits in the notifications region; the "status" role belongs to its screen reader announcement.
  const toast = page.getByRole("region", { name: "Notifications" }).getByRole("listitem")
    .filter({ hasText: "Webhook disabled" })
  await expect(toast).toBeVisible()
  await expect(page.getByRole("button", { name: "Enable webhook" })).toBeVisible()
  await toast.getByRole("button", { name: "Undo" }).click()

  await expect(page.getByRole("status").filter({ hasText: "Webhook enabled" })).toBeVisible()
  await expect(page.getByRole("button", { name: "Disable webhook" })).toBeVisible()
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
