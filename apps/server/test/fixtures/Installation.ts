/**
 * Seeds one installed app per test case, so a failure in one case never hides another.
 */
import * as ProofKey from "@envoyos/applications/ProofKey"
import type { Installation } from "@envoyos/applications/Registry"
import { installations } from "@envoyos/applications/Schema"
import { sha256Base64Url } from "@envoyos/crypto/Digest"
import { Database } from "@envoyos/database/Database"
import { Credentials } from "@envoyos/identity/Credentials"
import { InstallationId } from "@envoyos/sdk/Identifiers"
import { Clock, Effect, FileSystem, Layer, Redacted, type Schema } from "effect"
import { FetchHttpClient } from "effect/http"
import { randomUUID } from "node:crypto"

import { storageOperation } from "../../src/modules/storage/Installed.ts"
import { freshOwner } from "./Owner.ts"
import { asRequest } from "./Request.ts"

type Release = Installation["release"]

/** What a case changes about the default storage app. Every field left out keeps the default. */
export interface Seed {
  /**
   * The slug prefix. The fixture appends part of the ID, since slugs and origins are unique, and uses the result as
   * the manifest id too, as a deployment does.
   */
  readonly slug?: string
  /** The publisher fingerprint the release is pinned to. */
  readonly publisher?: string
  readonly name?: string
  readonly grants?: ReadonlyArray<string>
  readonly features?: Release["features"]
  readonly manifest?: Partial<Release["manifest"]>
  /** An owner an earlier seed in the same case made. A seed without one makes a fresh owner. */
  readonly owner?: Effect.Success<typeof freshOwner>
}

const storageGrants = [
  "storage.objects.share",
  "storage.objects.read",
  "storage.objects.reserve",
  "storage.objects.write",
  "storage.objects.publish",
  "storage.processing.run"
]

/** The vault the test servers run with: none is configured, so sealed values stay in the clear. */
export const noVault = Credentials.optionalLayer.pipe(Layer.provide([FileSystem.layerNoop({}), FetchHttpClient.layer]))

/** The sealed proof key of an installation whose credential is `credential`, as enrollment stores it. */
export const proofKeyFor = (installation: string, credential: string) =>
  ProofKey.seal(installation, ProofKey.derive(Redacted.make(credential))).pipe(Effect.provide(noVault))

/**
 * Inserts an active installation for the workspace owner and returns its row, the owner, the app's bearer token and
 * a request context at the test clock's time. `prepare` and `invoke` call installed storage as that app.
 */
export const seedInstallation = Effect.fnUntraced(function*(seed: Seed = {}) {
  const db = yield* Database

  // Owner-scoped rows from earlier cases, such as connections and models, never match a fresh owner.
  const owner = seed.owner ?? (yield* freshOwner)
  const { actor } = owner

  const id = InstallationId.make(randomUUID())
  const slug = (seed.slug ?? "storage-fixture") + "-" + id.slice(0, 8)
  const token = randomUUID()
  const name = seed.name ?? "Receipts"
  const installation: Installation = {
    id,
    slug,
    name: null,
    lockedName: null,
    publisher: seed.publisher ?? "test",
    credential: sha256Base64Url(token),
    proofKey: yield* proofKeyFor(id, token),
    digest: "test",
    revision: 1,
    restoring: null,
    restoreReceipt: null,
    restoreGeneration: 1,
    healthy: true,
    lastUsed: null,
    status: "active",
    origin: "https://" + slug + ".os.localhost",
    grants: [...(seed.grants ?? storageGrants)],
    release: {
      manifest: {
        format: 1,
        profile: "data",
        name,
        version: "1.0.0",
        description: "Test",
        resources: [{ name: "entry", label: "Entry" }, { name: "draft", label: "Draft" }],
        capabilities: { required: ["storage.objects.share"], optional: [] },
        ...seed.manifest,
        id: slug
      },
      manifestDigest: "test",
      format: 1,
      issued: 0,
      image: "test",
      apiMajor: 1,
      schema: { min: 1, max: 1 },
      features: seed.features ?? ["http"],
      version: "1.0.0"
    }
  }
  yield* db.insert(installations).values(installation)

  const now = yield* Clock.currentTimeMillis
  const request = { actor, now, apps: [], origin: "local", traceId: randomUUID() }
  const prepare = (operation: string, payload: Schema.Json, resource = "entry", app = installation) =>
    db.transaction((tx) =>
      storageOperation(app, "storage." + operation, resource, payload).pipe(asRequest({ ...request, tx }))
    )
  const invoke = Effect.fnUntraced(
    function*(operation: string, payload: Schema.Json, resource = "entry", app = installation) {
      const value = yield* prepare(operation, payload, resource, app)
      return Effect.isEffect(value) ? yield* value : value
    }
  )

  return { db, owner, actor, installation, token, now, request, prepare, invoke }
})

/** The default storage app: every storage grant and an `entry` and a `draft` resource. */
export const installedContext = seedInstallation()
