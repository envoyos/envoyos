/**
 * Run the same import, grant and approval journey in both Console modes.
 * @stability unstable
 * @since 0.0.1
 */
import { expect, type Page, type Request } from "@playwright/test"
import { randomUUID } from "node:crypto"

/** @internal */
export async function toolsJourney(page: Page, origin: string, preview: boolean) {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(origin + (preview ? "/integrations?preview=household" : "/integrations"))
  await page.getByRole("button", { name: "Import OpenAPI" }).click()
  const dialog = page.getByRole("dialog")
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
  await dialog.getByLabel("Server URL").fill("http://localhost")
  await dialog.getByRole("button", { name: "Review operations" }).click()
  await expect(dialog.getByRole("alert")).toContainText("public HTTPS")
  await dialog.getByLabel("Server URL").fill("")
  await dialog.getByRole("button", { name: "Review operations" }).click()
  await dialog.getByRole("button", { name: "Reads only" }).click()
  await expect(dialog).toContainText("1 of 2 selected")
  await dialog.getByRole("button", { name: "Select all" }).click()
  await dialog.getByLabel(/API key for X-Library-Key/).fill(randomUUID())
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
  // The old screen stays mounted until the history route loads, and it also shows "addBook". Rows exist only in the
  // history, so this waits for the new screen.
  const pending = page.getByRole("row").filter({ hasText: "Pending" }).filter({ hasText: /add.?book/i })
  await pending.getByRole("link", { name: /add.?book/i }).click()
  await page.getByRole("button", { name: "Inspect request" }).click()
  await expect(page.locator("pre").filter({ hasText: "Ocean" })).toBeVisible()
  await page.getByRole("button", { name: "Approve", exact: true }).click()
  await page.getByRole("button", { name: "Run approved request" }).click()
  await expect(page.getByRole("button", { name: "Run approved request" })).toHaveCount(0)
}

/** @internal */
export async function apiOAuthJourney(page: Page, origin: string, preview: boolean) {
  const host = "https://library.example.com"
  // The handler only answers. Each sign-in is checked after the route fulfils it, so a wrong value fails at its
  // assertion in `expectSignIn`, not as a locator timeout.
  let signIns = 0
  const nextSignIn = () => page.waitForRequest((request) => request.url().startsWith(host + "/authorize"))
  const expectSignIn = async (request: Request) => {
    const fields = new URL(request.url()).searchParams
    expect(fields.get("code_challenge_method")).toBe("S256")
    expect(fields.get("scope")).toContain("books.read")
    const client = await page.request.get(fields.get("client_id")!)
    expect((await client.json()).redirect_uris).toEqual([fields.get("redirect_uri")])
  }
  if (!preview) {
    await page.route(host + "/authorize**", (route) => {
      const fields = new URL(route.request().url()).searchParams
      const callback = new URL(fields.get("redirect_uri") ?? host)
      callback.searchParams.set("state", fields.get("state") ?? "")
      callback.searchParams.set("code", randomUUID())
      callback.searchParams.set("iss", host)
      signIns++
      return route.fulfill({ status: 302, headers: { location: callback.href } })
    })
  }
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(origin + (preview ? "/integrations?preview=household" : "/integrations"))
  await page.getByRole("button", { name: "Import OpenAPI" }).click()
  const dialog = page.getByRole("dialog")
  await dialog.getByLabel("JSON or YAML").fill(JSON.stringify({
    openapi: "3.1.0",
    info: { title: "Reading", version: "1" },
    servers: [{ url: host }],
    components: {
      securitySchemes: {
        books: {
          type: "oauth2",
          flows: {
            authorizationCode: {
              authorizationUrl: host + "/authorize",
              tokenUrl: host + "/token",
              scopes: { "books.read": "Read books" }
            }
          }
        }
      }
    },
    security: [{ books: ["books.read"] }],
    paths: { "/books": { get: { operationId: "listBooks" } } }
  }))
  await dialog.getByRole("button", { name: "Review operations" }).click()
  await dialog.getByRole("button", { name: "Reads only" }).click()
  await dialog.getByRole("button", { name: "Set up OAuth" }).click()
  await dialog.getByRole("button", { name: "Check OAuth settings" }).click()
  await expect(dialog.getByRole("checkbox", { name: /books.read/ })).toBeDisabled()
  await dialog.getByRole("checkbox", { name: "offline_access" }).click()
  await expect(dialog.getByRole("combobox", { name: "OAuth client" })).toContainText("metadata")
  const firstSignIn = preview ? undefined : nextSignIn()
  await dialog.getByRole("button", { name: "Continue to sign in" }).click()
  if (firstSignIn) await expectSignIn(await firstSignIn)
  await expect(page.getByRole("button", { name: "Grant app access" })).toBeVisible()
  if (preview) {
    await page.getByRole("button", { name: "Grant app access" }).click()
    await expect(dialog.getByRole("combobox", { name: "Account", exact: true })).toContainText("Reading")
    return
  }
  await page.getByRole("link", { name: "Reading", exact: true }).click()
  const secondSignIn = nextSignIn()
  await page.getByRole("button", { name: "Reconnect account" }).click()
  await expectSignIn(await secondSignIn)
  await expect(page.getByRole("button", { name: "Grant app access" })).toBeVisible()
  expect(signIns).toBe(2)
}
