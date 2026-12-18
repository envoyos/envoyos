/**
 * Run the same import, grant and approval journey in both Console modes.
 * @stability unstable
 * @since 0.0.1
 */
import { expect, type Page } from "@playwright/test"
import { randomUUID } from "node:crypto"

/** @internal */
export async function toolsJourney(page: Page, origin: string, preview: boolean) {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(origin + (preview ? "/integrations?preview" : "/integrations"))
  await page.getByRole("button", { name: "Import OpenAPI" }).click()
  const dialog = page.getByRole("dialog")
  if (preview) await dialog.getByRole("button", { name: "Use example" }).click()
  else {
    await dialog.getByLabel("JSON or YAML").fill(JSON.stringify({
      openapi: "3.1.0",
      info: { title: "Library", version: "1" },
      servers: [{ url: "https://library.example.com/v1" }],
      components: { securitySchemes: { library: { type: "apiKey", in: "header", name: "X-Library-Key" } } },
      security: [{ library: [] }],
      paths: {
        "/books": {
          get: {
            operationId: "searchBooks",
            summary: "Search books",
            parameters: [{ in: "query", name: "query", required: true, schema: { type: "string" } }]
          },
          post: {
            operationId: "addBook",
            summary: "Add a book",
            requestBody: {
              required: true,
              content: {
                "application/json": {
                  schema: { type: "object", required: ["title"], properties: { title: { type: "string" } } }
                }
              }
            }
          }
        }
      }
    }))
  }
  await dialog.getByLabel("Server URL").fill("http://localhost")
  await dialog.getByRole("button", { name: "Review operations" }).click()
  await expect(dialog.getByRole("alert")).toContainText("public HTTPS")
  await dialog.getByLabel("Server URL").fill("")
  await dialog.getByRole("button", { name: "Review operations" }).click()
  await dialog.getByRole("button", { name: "Reads only" }).click()
  await expect(dialog).toContainText("1 of 2 selected")
  await dialog.getByRole("button", { name: "Select all" }).click()
  if (!preview) await dialog.getByLabel(/API key for X-Library-Key/).fill(randomUUID())
  await dialog.getByRole("button", { name: "Import tools" }).click()
  await dialog.getByRole("button", { name: "Grant app access" }).click()
  await dialog.getByRole("combobox", { name: "Application" }).click()
  if (preview) await page.getByRole("option").first().click()
  else await page.getByRole("option", { name: /alpha/i }).first().click()
  await dialog.getByLabel("Slot").fill("books")
  await dialog.getByRole("button", { name: "Discover", exact: true }).click()
  await dialog.getByRole("combobox", { name: "Target", exact: true }).click()
  await page.getByRole("option", { name: "https://library.example.com" }).click()
  await dialog.getByRole("checkbox", { name: /Search books/ }).click()
  await dialog.getByRole("checkbox", { name: /Add a book/ }).click()
  await dialog.getByRole("button", { name: "Save access" }).click()
  await expect(dialog).toHaveCount(0)

  await page.setViewportSize({ width: 1280, height: 800 })
  await page.getByRole("combobox", { name: "Run a connected tool" }).click()
  await page.getByRole("option", { name: /books/ }).click()
  await page.getByText("Preview request", { exact: true }).click()
  await page.getByRole("combobox", { name: "Operation", exact: true }).click()
  await page.getByRole("option", { name: /search.?books/i }).click()
  const check = page.getByRole("button", { name: "Check request" })
  await check.click()
  await expect(page.getByRole("alert").filter({ hasText: /fields|invalid|input|permissions|request/i }).first())
    .toBeVisible()
  await page.getByLabel("Query", { exact: true }).fill("ocean")
  await check.click()
  await page.getByRole("button", { name: "Run tool", exact: true }).click()
  await expect(page.locator("pre").filter({ hasText: "\"completed\"" })).toBeVisible()
  await page.getByRole("combobox", { name: "Operation", exact: true }).click()
  await page.getByRole("option", { name: /add.?book/i }).click()
  await page.getByLabel("Example input (JSON)").fill(JSON.stringify({ body: { title: "Ocean" } }))
  await check.click()
  await page.getByRole("button", { name: "Request approval" }).click()
  await expect(page.locator("pre").filter({ hasText: "\"pending\"" })).toBeVisible()
  await page.getByText("Open history and approvals").click()
  await page.getByText(/add.?book/i).first().click()
  await page.getByRole("button", { name: "Inspect request" }).click()
  await expect(page.locator("pre").filter({ hasText: "Ocean" })).toBeVisible()
  await page.getByRole("button", { name: "Approve", exact: true }).click()
  await page.getByRole("button", { name: "Run approved request" }).click()
  await expect(page.getByRole("button", { name: "Run approved request" })).toHaveCount(0)
}
