/**
 * Run the same import, grant and approval journey in both Console modes.
 * @stability unstable
 * @since 0.0.1
 */
import { expect, type Page, type Request } from "@playwright/test"
import { randomUUID } from "node:crypto"

/** @internal */
export async function toolsJourney(page: Page, origin: string, preview: boolean) {
  const app = preview ? "Analytics" : "Alpha"
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(origin + (preview ? "/integrations?preview=household" : "/integrations"))
  await page.getByRole("button", { name: "Add an API" }).click()
  const dialog = page.getByRole("dialog")
  await dialog.getByLabel("Or paste it here").fill(JSON.stringify({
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
  await dialog.getByRole("button", { name: "More options" }).click()
  await dialog.getByLabel("Server address").fill("http://localhost")
  await dialog.getByRole("button", { name: "Continue" }).click()
  await expect(dialog.getByRole("alert")).toContainText("public HTTPS")
  await dialog.getByLabel("Server address").fill("")
  await dialog.getByRole("button", { name: "Continue" }).click()
  await expect(dialog).toContainText("1 of 2")
  await dialog.getByRole("button", { name: "All", exact: true }).click()
  await expect(dialog).toContainText("2 of 2")
  await dialog.getByLabel("Key", { exact: true }).fill(randomUUID())
  await dialog.getByRole("button", { name: "Connect", exact: true }).click()
  await dialog.getByRole("switch", { name: app }).click()
  const level = dialog.getByRole("radiogroup", { name: "What " + app + " can do" })
  await level.getByRole("radio", { name: "Read and change" }).click()
  await expect(level.getByRole("radio", { name: "Read and change" })).toBeChecked()
  await dialog.getByRole("button", { name: "Done", exact: true }).click()
  await expect(dialog).toHaveCount(0)

  await page.setViewportSize({ width: 1280, height: 800 })
  await page.getByRole("button", { name: "Search books" }).click()
  await dialog.getByRole("button", { name: "Check", exact: true }).click()
  await expect(dialog.getByRole("alert").filter({ hasText: /fields|invalid|input|permissions|request/i }).first())
    .toBeVisible()
  await dialog.getByLabel("Query", { exact: true }).fill("ocean")
  await dialog.getByRole("button", { name: "Check", exact: true }).click()
  await expect(dialog).toContainText("This is allowed")
  await dialog.getByRole("button", { name: "Run", exact: true }).click()
  await expect(dialog).toContainText("Done.")
  await page.keyboard.press("Escape")
  await page.getByRole("button", { name: "Add a book" }).click()
  await dialog.getByLabel("Input as JSON").fill(JSON.stringify({ body: { title: "Ocean" } }))
  await dialog.getByRole("button", { name: "Ask to run" }).click()
  await expect(dialog).toContainText("Waiting for your OK.")
  await dialog.getByRole("link", { name: "Review it" }).click()
  await expect(page.getByText("Ocean")).toBeVisible()
  await page.getByRole("button", { name: "Approve", exact: true }).click()
  await page.getByRole("button", { name: "Run it" }).click()
  await expect(page.getByRole("button", { name: "Run it" })).toHaveCount(0)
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
  await page.getByRole("button", { name: "Add an API" }).click()
  const dialog = page.getByRole("dialog")
  await dialog.getByLabel("Or paste it here").fill(JSON.stringify({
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
  await dialog.getByRole("button", { name: "Continue", exact: true }).click()
  // The first step reviews what apps can use, the second checks how the API signs people in.
  await expect(dialog).toContainText("1 of 1")
  await dialog.getByRole("button", { name: "Continue", exact: true }).click()
  await expect(dialog).toContainText("how this API signs people in")
  await dialog.getByRole("button", { name: "Continue", exact: true }).click()
  await expect(dialog.getByRole("checkbox", { name: /books.read/ })).toBeDisabled()
  await dialog.getByRole("checkbox", { name: "offline_access" }).click()
  const firstSignIn = preview ? undefined : nextSignIn()
  await dialog.getByRole("button", { name: "Continue to Reading" }).click()
  if (firstSignIn) await expectSignIn(await firstSignIn)
  // Signing in comes back to the step that asks which apps may use the account.
  await expect(dialog.getByRole("heading", { name: "Which apps can use Reading?" })).toBeVisible()
  await dialog.getByRole("button", { name: "Done", exact: true }).click()
  await expect(dialog).toHaveCount(0)
  if (preview) return

  await page.getByRole("button", { name: "Actions for Reading" }).click()
  const secondSignIn = nextSignIn()
  await page.getByRole("menuitem", { name: "Reconnect" }).click()
  await expectSignIn(await secondSignIn)
  await expect(dialog.getByRole("heading", { name: "Which apps can use Reading?" })).toBeVisible()
  expect(signIns).toBe(2)
}
