/**
 * Tests that the CORS policy admits every route Home, Console and Share call from their own origins. A refused route
 * fails only in a real browser, so the test reads each app's typed endpoint calls from its source.
 */
import { NodeServices } from "@effect/platform-node"
import { assert, it } from "@effect/vitest"
import { ConfigProvider, Effect, FileSystem, Path } from "effect"
import { HttpApi, type HttpApiEndpoint, HttpApiGroup } from "effect/http-api"

import { serverConfig } from "../../src/config/ServerConfig.ts"
import { homeRoutes, origins } from "../../src/platform/http/Origin.ts"
import { apiContract } from "../../src/roles/Api.ts"
import { domain } from "../fixtures/Applications.ts"

const root = new URL("../../../../", import.meta.url).pathname
const id = "0b9f2a63-3c1d-4f6e-9a57-2d8e4b1c7f30"
const concrete = (endpoint: HttpApiEndpoint.Top) => endpoint.path.replace(/:[^/]+/g, id)

const policy = Effect.gen(function*() {
  const config = yield* serverConfig.pipe(
    Effect.provide(ConfigProvider.layer(ConfigProvider.fromUnknown({ DOMAIN: domain, FIXTURES: "true" })))
  )
  const allowed = origins(config, homeRoutes(apiContract(config)))
  const { home, api, console, share } = config.branding.origins

  return { allowed, home, api, console, share }
})

// Every group `@envoyos/api` exports, by its export name, as app code imports it.
const apiGroups = Effect.gen(function*() {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const directory = path.join(root, "packages/api/src")
  const groups = new Map<string, HttpApiGroup.Top>()

  for (const file of yield* fs.readDirectory(directory)) {
    const module: Record<string, unknown> = yield* Effect.promise(() => import(path.join(directory, file)))

    for (const [name, value] of Object.entries(module)) {
      if (HttpApiGroup.isHttpApiGroup(value)) groups.set(name, value)
    }
  }

  return groups
})

// The endpoints an app's source passes to `Endpoint.make` or `Endpoint.group`, outside its preview.
const calledEndpoints = Effect.fnUntraced(function*(app: string) {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const groups = yield* apiGroups
  const source = path.join(root, "apps", app, "src")
  const call =
    /Endpoint\.(make|group)\(\s*([A-Za-z]+)(?:\.prefix\("([^"]*)"\))?(?:\.endpoints(?:\.([A-Za-z]+)|\["([^"]+)"\]))?/g
  const found: Array<HttpApiEndpoint.Top> = []

  for (const file of yield* fs.readDirectory(source, { recursive: true })) {
    if (file.startsWith("preview") || !/\.tsx?$/.test(file)) continue

    for (const match of (yield* fs.readFileString(path.join(source, file))).matchAll(call)) {
      const [, kind, name, prefix, member, quoted] = match
      const declared = groups.get(name!)
      assert.isDefined(declared, app + " calls an unknown group " + name)

      const group = prefix ? declared.prefix(prefix as `/${string}`) : declared
      const endpoints = Object.values(group.endpoints) as Array<HttpApiEndpoint.Top>

      if (kind === "group") found.push(...endpoints)
      else found.push(group.endpoints[(member ?? quoted)!] as HttpApiEndpoint.Top)
    }
  }

  assert.isNotEmpty(found)
  return found
})

const host = (origin: string) => new URL(origin).host

it.effect("admits every route Home calls from its origin", () =>
  Effect.gen(function*() {
    const { allowed, home, api } = yield* policy
    const refused: Array<string> = []
    const check = (target: string, path: string, url = path) => {
      if (allowed(host(target), path, home, url) !== "credentialed") refused.push(path)
    }

    for (const endpoint of yield* calledEndpoints("home")) {
      const path = concrete(endpoint)
      check(path.startsWith("/identity/") ? home : api, path)
    }

    // Home sends these without a typed endpoint.
    for (
      const path of ["/system/telemetry/browser", "/system/wallpapers", "/system/session", "/system/bootstrap/home"]
    ) {
      check(api, path)
    }
    check(api, "/system/live", "/system/live?resource=widget")

    assert.deepStrictEqual(refused, [])
  }).pipe(Effect.provide(NodeServices.layer)))

it.effect("admits every route Share calls on the share host", () =>
  Effect.gen(function*() {
    const { allowed, share } = yield* policy
    const paths = [
      ...(yield* calledEndpoints("share")).map(concrete),
      "/telemetry/browser",
      "/storage/objects/" + id + "/content"
    ]

    assert.deepStrictEqual(paths.filter((path) => allowed(host(share), path, share) !== "credentialed"), [])
  }).pipe(Effect.provide(NodeServices.layer)))

it.effect("admits every route Console's client calls", () =>
  Effect.gen(function*() {
    const { allowed, console, api } = yield* policy
    const { EnvoyosApi } = yield* Effect.promise(() => import(root + "packages/client/src/Atoms.ts"))
    const refused: Array<string> = []

    HttpApi.reflect(EnvoyosApi as HttpApi.HttpApi<string, HttpApiGroup.Constraint>, {
      onGroup: () => {},
      onEndpoint: ({ endpoint }) => {
        const path = concrete(endpoint)
        if (allowed(host(api), path, console) !== "credentialed") refused.push(path)
      }
    })

    assert.deepStrictEqual(refused, [])
  }))

it.effect("lets any browser read which origins may use Home's passkeys, on Home alone", () =>
  Effect.gen(function*() {
    const { allowed, home, api, console } = yield* policy

    assert.strictEqual(allowed(host(home), "/.well-known/webauthn", console), "public")
    assert.strictEqual(allowed(host(api), "/.well-known/webauthn", console), "denied")
  }))

it.effect("refuses Home's origin on a route only Console calls", () =>
  Effect.gen(function*() {
    const { allowed, home, api } = yield* policy

    for (
      const path of ["/system/bootstrap/console", "/system/ai/filters", "/system/intents/" + id + "/cancel"]
    ) {
      assert.strictEqual(allowed(host(api), path, home), "denied", path)
    }
  }))
