/**
 * The first-run setup routes on a real server with an owner session, a host agent directory and fake providers.
 */
import { NodeHttpServer, NodeServices } from "@effect/platform-node"
import { sha256Base64Url } from "@envoyos/crypto/Digest"
import { secretHex } from "@envoyos/crypto/Random"
import { Database } from "@envoyos/database/Database"
import { Credentials } from "@envoyos/identity/Credentials"
import { families, sessions } from "@envoyos/identity/Schema"
import { appCookie, proof } from "@envoyos/identity/Sessions"
import type { ProviderChange } from "@envoyos/protocol/HostProviders"
import { Clock, ConfigProvider, Effect, FileSystem, Layer } from "effect"
import { FetchHttpClient, HttpClient, HttpClientRequest, HttpRouter, HttpServer } from "effect/http"
import { HttpApi, HttpApiBuilder } from "effect/http-api"
import { TestClock } from "effect/testing"
import { randomUUID } from "node:crypto"

import { DeploymentEnvironment, testChange } from "../../src/config/ProviderChanges.ts"
import { serverConfig } from "../../src/config/ServerConfig.ts"
import { setupRoutes } from "../../src/modules/setup/Http.ts"
import { ProviderTest } from "../../src/modules/setup/ProviderTest.ts"
import { ownerSession } from "../../src/platform/http/security/Sessions.ts"
import { Postgres } from "../setup/Postgres.ts"
import { recordingFetch } from "./Fetch.ts"
import { freshOwner } from "./Owner.ts"
import { configured } from "./ServerServices.ts"

const providers = { revision: 2, telegram: "environment", axiom: "environment", r2: "environment" }

/**
 * Serves the setup for a new owner. `answer` stands for every provider the server calls, and `requests` holds those
 * calls. The bucket test speaks S3 through its own client, so it is replaced and `buckets` records what it received.
 * `report` rewrites the host agent's status.
 */
export const setupServer = Effect.fnUntraced(function*(
  answer: (request: Request) => Response | Promise<Response>,
  environment: Record<string, string> = {}
) {
  const { runtime } = yield* Postgres
  const fs = yield* FileSystem.FileSystem
  const root = yield* fs.makeTempDirectoryScoped()
  const now = yield* TestClock.withLive(Clock.currentTimeMillis)
  yield* TestClock.setTime(now)

  const key = secretHex()
  yield* fs.makeDirectory(root + "/in")
  yield* fs.makeDirectory(root + "/out")
  yield* fs.writeFileString(root + "/out/key", key)
  const report = (status: object) =>
    fs.writeFileString(
      root + "/out/status.json",
      JSON.stringify({
        at: now,
        domain: "example.test",
        managed: [],
        capacity: 1,
        history: [],
        catalog: [],
        review: null,
        providers,
        ...status
      })
    )
  yield* report({})

  const { fetch, requests } = recordingFetch(answer)
  const buckets: Array<typeof ProviderChange.Type> = []
  const values = ConfigProvider.fromUnknown({ DOMAIN: "example.test", ...environment })
  const routes = setupRoutes(yield* serverConfig.pipe(Effect.provideService(ConfigProvider.ConfigProvider, values)))
  // `FIXTURES` lets the vault take its key from the settings.
  const settings = {
    OS_AGENT_DIR: root,
    FIXTURES: "true",
    DEV_VAULT_KEY: secretHex(),
    DOMAIN: "example.test",
    ...environment
  }

  const server = HttpRouter.serve(
    HttpApiBuilder.layer(HttpApi.make("workspace").add(routes.group)).pipe(
      Layer.provide(routes.layer),
      Layer.provide(ownerSession([]))
    ),
    { disableListenLog: true, disableLogger: true }
  ).pipe(
    Layer.provide([
      Credentials.optionalLayer,
      Layer.succeed(DeploymentEnvironment, values),
      Layer.succeed(ProviderTest, (change) => {
        if (change.provider !== "r2" && change.provider !== "backup") return testChange(change)

        buckets.push(change)
        return Effect.succeed({ fields: {} })
      })
    ]),
    Layer.provide([FetchHttpClient.layer, Layer.succeed(FetchHttpClient.Fetch, fetch)]),
    Layer.provideMerge(configured(settings)),
    Layer.provideMerge(NodeHttpServer.layerTest),
    Layer.provideMerge(runtime)
  )
  const context = yield* Layer.build(server)

  return yield* Effect.gen(function*() {
    const db = yield* Database
    const client = yield* HttpClient.HttpClient
    const host = new URL(HttpServer.formatAddress((yield* HttpServer.HttpServer).address)).host
    const token = randomUUID()
    const owner = yield* freshOwner
    const [family] = yield* db.insert(families).values({
      subject: owner.id,
      digest: randomUUID(),
      kind: "owner",
      verified: now,
      expires: now + 600000
    }).returning()
    yield* db.insert(sessions).values({ host, app: "system", digest: sha256Base64Url(token), family: family.id })

    const headers = {
      host,
      origin: "https://example.test",
      cookie: appCookie("system") + "=" + token,
      "x-csrf": proof(token, "system")
    }
    const answered = Effect.fnUntraced(function*(request: HttpClientRequest.HttpClientRequest) {
      const response = yield* client.execute(HttpClientRequest.setHeaders(request, headers))

      return { status: response.status, body: JSON.parse(yield* response.text) }
    })

    return {
      db,
      owner,
      fs,
      root,
      key,
      now,
      requests,
      buckets,
      report,
      context,
      get: (path = "") => answered(HttpClientRequest.get("/system/setup" + path)),
      post: (path: string, body: object = {}) =>
        answered(HttpClientRequest.post("/system/setup" + path).pipe(HttpClientRequest.bodyJsonUnsafe(body)))
    }
  }).pipe(Effect.provideContext(context))
}, Effect.provide(NodeServices.layer))
