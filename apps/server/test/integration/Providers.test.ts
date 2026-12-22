/**
 * Tests the provider operation catalog, approvals and the calendar, workbook and paging adapters.
 */
import { NodeHttpServer } from "@effect/platform-node"
import { assert, layer } from "@effect/vitest"
import { describe, search } from "@envoyos/integrations/Catalogue"
import { IntegrationsConfig } from "@envoyos/integrations/IntegrationsConfig"
import { discover, execute, registered, validate } from "@envoyos/integrations/providers/Operations"
import { ConfigProvider, Effect, Layer, Redacted } from "effect"
import { FetchHttpClient, HttpRouter, HttpServer, HttpServerResponse } from "effect/http"
import { createServer } from "node:http"

const google = { token: Redacted.make("office-only"), origin: "https://www.googleapis.com" }

const paths: Array<string> = []

const receiver = HttpRouter.serve(
  HttpRouter.add(
    "*",
    "/*",
    Effect.fnUntraced(function*(request) {
      const { pathname, searchParams } = new URL(request.url, "http://localhost")
      const reply = HttpServerResponse.jsonUnsafe

      paths.push(pathname)

      if (pathname === "/calendar/v3/calendars/en.indian%23holiday%40group.v.calendar.google.com") {
        return reply({ summary: "Holidays" })
      }

      if (pathname === "/api/users/@me/") {
        return reply({ organizations: [{ id: "first" }, { id: "second" }] })
      }

      if (pathname === "/api/organizations/first/projects/") {
        return reply({ results: [{ id: 7, name: "Production", api_token: "do not forward" }] })
      }

      if (pathname === "/api/organizations/second/projects/") {
        return reply({ results: [{ id: 8, name: "Production" }] })
      }

      if (pathname === "/api/projects/7/dashboards/") {
        return reply({
          results: [{ id: 1, name: "Home", api_token: "do not forward", offset: searchParams.get("offset") }],
          next: "https://elsewhere.example/api/projects/8/dashboards/?offset=25"
        })
      }

      if (
        pathname === "/v4/spreadsheets/workbook/values/A1%3AB2" && request.method === "PUT" &&
        request.headers.authorization === "Bearer office-only"
      ) {
        return reply({ format: searchParams.get("valueInputOption"), input: yield* request.json.pipe(Effect.orDie) })
      }

      if (pathname === "/api/projects/8/dashboards/") {
        return HttpServerResponse.redirect("/private")
      }

      if (pathname === "/api/projects/9/dashboards/") {
        return HttpServerResponse.empty({ status: 429, headers: { "retry-after": "11" } })
      }

      if (pathname === "/api/projects/10/dashboards/") {
        return reply({ results: { "unexpected": "shape" } })
      }

      return HttpServerResponse.empty({ status: 503 })
    })
  ),
  { disableListenLog: true, disableLogger: true }
).pipe(
  Layer.provideMerge(NodeHttpServer.layer(() => createServer(), { port: 0, host: "127.0.0.1" }))
)

const fixture = HttpServer.addressFormattedWith((origin) => Effect.succeed({
  origin,
  token: Redacted.make("analytics-only"),
  environment: Layer.fresh(IntegrationsConfig.layer).pipe(
    Layer.provideMerge(ConfigProvider.layer(ConfigProvider.fromUnknown({
      FIXTURES: "true",
      PROVIDER_FIXTURE_ORIGIN: origin
    }))),
    Layer.orDie
  )
}))

function operation(name: string) {
  const entry = registered.get(name)

  if (!entry) {
    throw new Error("Missing operation " + name)
  }

  return entry
}

layer(receiver)("Provider adapters", (it) => {
  it.effect.each([
    {
      name: "github.issues.list",
      provider: "github",
      target: "repository",
      risk: "read",
      approval: false,
      required: undefined
    },
    {
      name: "github.issues.create",
      provider: "github",
      target: "repository",
      risk: "publish",
      approval: true,
      required: ["title"]
    },
    {
      name: "google.drive.files.rename",
      provider: "google",
      target: "file",
      risk: "write",
      approval: true,
      required: ["name"]
    },
    {
      name: "google.gmail.messages.send",
      provider: "google",
      target: "account",
      risk: "publish",
      approval: true,
      required: ["to", "subject", "text"]
    },
    {
      name: "resend.emails.send",
      provider: "resend",
      target: "domain",
      risk: "publish",
      approval: true,
      required: ["sender", "to", "subject", "text"]
    }
  ])(
    "describes $name for the Console preview",
    ({ name, provider, target, risk, approval, required }) =>
      Effect.gen(function*() {
        const item = search(name).find((row) => row.name === name)
        const { input } = yield* describe(name)

        assert.containsSubset(item, { name, provider, target, risk, approval })
        assert.strictEqual(input.dialect, "draft-2020-12")
        assert.deepEqual((input.schema as { readonly required?: ReadonlyArray<string> }).required, required)
      })
  )

  it.effect("asks for approval before every operation that changes provider data", () =>
    Effect.sync(() => {
      const unapproved = search().filter((item) => item.risk !== "read" && !item.approval)

      assert.deepEqual(unapproved.map((item) => item.name), [])
    }))

  it.effect("describes operations without request builders or credential inputs", () =>
    Effect.gen(function*() {
      const described = yield* Effect.forEach(search(), (item) => describe(item.name))
      const serialized = JSON.stringify(described)

      assert.deepEqual(JSON.parse(serialized), described)
      assert.deepEqual(Object.keys(search("github.issues.create")[0]).sort(), [
        "approval",
        "description",
        "name",
        "paged",
        "provider",
        "risk",
        "scopes",
        "target"
      ])
      assert.notMatch(serialized, /"(token|access_token|api_token|api_key|apiKey|authorization|password|secret)":/)
    }))

  it.effect("encodes calendar IDs, pins workbook writes and distinguishes a lost acknowledgement", () =>
    Effect.gen(function*() {
      const { environment } = yield* fixture
      const holidays = yield* execute(operation("google.calendar.get"), {
        ...google,
        target: "en.indian#holiday@group.v.calendar.google.com",
        input: {}
      }).pipe(Effect.provide(environment))

      assert.deepEqual(holidays.data, { summary: "Holidays" })

      const update = operation("google.sheets.values.update")
      const input = { range: "A1:B2", values: [["=3+4", 7]] }
      const run = (target: string) => execute(update, { ...google, target, input }).pipe(Effect.provide(environment))

      const report = operation("posthog.analytics.summary")

      assert.strictEqual((yield* Effect.flip(validate(report, { projectId: "other" }))).reason, "Invalid")

      const result = yield* run("workbook")

      assert.deepEqual(result.data, { format: "RAW", input: { values: input.values } })
      assert.strictEqual((yield* Effect.flip(run("missing"))).reason, "Unknown")
      assert.strictEqual((yield* Effect.flip(run("../other"))).reason, "Invalid")
      assert.strictEqual((yield* Effect.flip(validate(update, { ...input, spreadsheetId: "other" }))).reason, "Invalid")
    }).pipe(Effect.provide(FetchHttpClient.layer)))

  it.effect("follows organization cursors and extracts offsets without following external URLs", () =>
    Effect.gen(function*() {
      const account = yield* fixture

      yield* Effect.gen(function*() {
        const first = yield* discover("posthog", account, "project")

        assert.deepEqual(first.targets, [{ id: "7", label: "Production", kind: "project" }])

        const second = yield* discover("posthog", account, "project", first.next ?? undefined)

        assert.deepEqual(second.targets, [{ id: "8", label: "Production", kind: "project" }])
        assert.isNull(second.next)

        const dashboards = operation("posthog.dashboards.list")
        const list = (target: string, cursor?: string | null) =>
          execute(dashboards, { ...account, target, input: {}, cursor: cursor ?? null })
        const page = yield* list("7")
        const next = yield* list("7", page.next)

        assert.deepEqual(next.data, {
          results: [{ id: 1, name: "Home", offset: "25" }]
        })
        assert.strictEqual((yield* Effect.flip(list("8"))).reason, "Rejected")
        assert.notInclude(paths, "/private")
        assert.strictEqual((yield* Effect.flip(list("9"))).retryAfter, 11)
        assert.strictEqual((yield* Effect.flip(list("10"))).reason, "Rejected")
        assert.strictEqual((yield* Effect.flip(list("7", "1&project=8"))).reason, "Invalid")
      }).pipe(Effect.provide(account.environment))
    }).pipe(Effect.provide(FetchHttpClient.layer)))
})
