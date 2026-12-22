/**
 * Tests the GitHub, Cloudflare and Vercel provider adapters against a local stub server.
 */
import { NodeHttpServer } from "@effect/platform-node"
import { assert, layer } from "@effect/vitest"
import { IntegrationsConfig } from "@envoyos/integrations/IntegrationsConfig"
import { discover, execute, identify, registered, validate } from "@envoyos/integrations/providers/Operations"
import { ConfigProvider, Effect, Layer, Redacted } from "effect"
import { FetchHttpClient, HttpRouter, HttpServer, HttpServerResponse } from "effect/http"
import { createServer } from "node:http"

const zone = "a".repeat(32)

const token = "b".repeat(32)

const receiver = HttpRouter.serve(
  HttpRouter.add(
    "*",
    "/*",
    Effect.fnUntraced(function*(request) {
      const { pathname, searchParams } = new URL(request.url, "http://localhost")
      const reply = HttpServerResponse.jsonUnsafe

      if (request.headers.authorization === "Bearer github-test") {
        if (pathname === "/user") return reply({ id: 9, login: "renamed" })

        if (pathname === "/user/repos") return reply([{ id: 23, full_name: "team/backend" }])

        if (pathname === "/repositories/23/pulls/7/merge" && request.method === "PUT") {
          return reply({ merged: true, body: yield* request.json.pipe(Effect.orDie) })
        }
      }

      if (request.headers.authorization === "Bearer cloudflare-test") {
        if (pathname === "/client/v4/user/tokens/verify") {
          return reply({ success: true, result: { id: token, status: "active" } })
        }

        if (pathname === "/client/v4/zones") {
          return reply({ success: true, result: [{ id: zone, name: "example.org" }] })
        }

        if (pathname === "/client/v4/zones/" + zone + "/purge_cache" && request.method === "POST") {
          return reply({ success: true, result: yield* request.json.pipe(Effect.orDie) })
        }

        return reply({ success: false, errors: [{ message: "not authorized" }] })
      }

      if (request.headers.authorization === "Bearer vercel-test") {
        const second = searchParams.get("until") === "100"
        const team = second ? "team_B" : "team_A"

        if (pathname === "/v2/teams") {
          return reply({ teams: [{ id: team, slug: "team" }], pagination: { next: second ? null : 100 } })
        }

        if (pathname === "/v10/projects" && !searchParams.get("teamId")) {
          return reply({
            projects: [
              { id: "prj_Own", name: "own", accountId: "user_1" },
              { id: "prj_App", name: "web", accountId: "team_A" }
            ],
            pagination: { next: null }
          })
        }

        if (pathname === "/v10/projects") {
          return reply({
            projects: [{ id: "prj_App", name: "web", accountId: searchParams.get("teamId"), env: ["not public"] }],
            pagination: { next: null }
          })
        }

        if (pathname === "/v7/deployments") {
          return reply({ query: Object.fromEntries(searchParams) })
        }
      }

      return HttpServerResponse.empty({ status: 403 })
    })
  ),
  { disableListenLog: true, disableLogger: true }
).pipe(Layer.provideMerge(NodeHttpServer.layer(() => createServer(), { port: 0, host: "127.0.0.1" })))

const environment = HttpServer.addressFormattedWith((origin) =>
  Effect.succeed(
    Layer.fresh(IntegrationsConfig.layer).pipe(
      Layer.provideMerge(ConfigProvider.layer(ConfigProvider.fromUnknown({
        FIXTURES: "true",
        PROVIDER_FIXTURE_ORIGIN: origin
      }))),
      Layer.orDie
    )
  )
)

function operation(name: string) {
  const item = registered.get(name)

  if (!item) throw new Error("Missing operation " + name)

  return item
}

layer(receiver)("Developer accounts", (it) => {
  it.effect("keeps a GitHub merge scoped to the repository ID and reviewed commit", () =>
    Effect.gen(function*() {
      const credential = { origin: "https://api.github.com", token: Redacted.make("github-test") }
      const services = yield* environment

      yield* Effect.gen(function*() {
        const profile = yield* identify("github", credential)
        const { targets } = yield* discover("github", credential, "repository")

        assert.strictEqual(profile.subject, "9")
        assert.deepEqual(targets, [{ kind: "repository", label: "team/backend", id: "23" }])

        const merge = operation("github.pulls.merge")
        const input = { number: 7, sha: "a".repeat(40), merge_method: "squash" }
        const result = yield* execute(merge, { ...credential, target: targets[0].id, input })

        assert.deepEqual(result.data, { merged: true, body: { sha: input.sha, merge_method: "squash" } })
        assert.strictEqual((yield* Effect.flip(validate(merge, { ...input, repository: 5 }))).reason, "Invalid")
      }).pipe(Effect.provide(services))
    }).pipe(Effect.provide(FetchHttpClient.layer)))

  it.effect("separates Cloudflare user token identity from zone access and rejects error envelopes", () =>
    Effect.gen(function*() {
      const credential = { origin: "https://api.cloudflare.com", token: Redacted.make("cloudflare-test") }
      const services = yield* environment

      yield* Effect.gen(function*() {
        const profile = yield* identify("cloudflare", credential)
        const { targets } = yield* discover("cloudflare", credential, "zone")

        assert.strictEqual(profile.subject, token)
        assert.strictEqual(targets[0].id, zone)

        const choice = { ...credential, target: targets[0].id, input: {} }
        const result = yield* execute(operation("cloudflare.cache.purgeAll"), choice)

        assert.deepEqual(result.data, { success: true, result: { purge_everything: true } })
        assert.strictEqual((yield* Effect.flip(execute(operation("cloudflare.dns.list"), choice))).reason, "Rejected")
      }).pipe(Effect.provide(services))
    }).pipe(Effect.provide(FetchHttpClient.layer)))

  it.effect("keeps Vercel team and project selection across team pages and lists personal projects last", () =>
    Effect.gen(function*() {
      const credential = { origin: "https://api.vercel.com", token: Redacted.make("vercel-test") }
      const services = yield* environment

      yield* Effect.gen(function*() {
        const first = yield* discover("vercel", credential, "vercelProject")
        const second = yield* discover("vercel", credential, "vercelProject", first.next ?? undefined)

        assert.strictEqual(first.targets[0].id, "team_A~prj_App")
        assert.deepEqual(second.targets, [{ kind: "vercelProject", id: "team_B~prj_App", label: "team/web" }])

        const personal = yield* discover("vercel", credential, "vercelProject", second.next ?? undefined)

        assert.deepEqual(personal.targets, [{ kind: "vercelProject", id: "prj_Own", label: "own" }])
        assert.isNull(personal.next)

        const list = operation("vercel.deployments.list")
        const result = yield* execute(list, { ...credential, target: second.targets[0].id, input: { branch: "dev" } })

        assert.deepEqual(result.data, { query: { branch: "dev", projectId: "prj_App", teamId: "team_B" } })
        assert.strictEqual((yield* Effect.flip(validate(list, { teamId: "team_A" }))).reason, "Invalid")
      }).pipe(Effect.provide(services))
    }).pipe(Effect.provide(FetchHttpClient.layer)))
})
