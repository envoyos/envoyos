/**
 * Signed releases and the deployment commands that plan, apply, enroll and activate them, on a catalog that starts
 * empty for each case.
 */
import { execute } from "@envoyos/applications/Deployment"
import { digestManifest, signingBytes } from "@envoyos/applications/Release"
import { installations } from "@envoyos/applications/Schema"
import { Database } from "@envoyos/database/Database"
import { CurrentActor, RequestContext } from "@envoyos/identity/Contract"
import { InstallationId } from "@envoyos/sdk/Identifiers"
import { pendingWork } from "@envoyos/workflows/Runs"
import { Effect, Ref, Schema } from "effect"
import { generateKeyPairSync, type KeyObject, randomUUID, sign } from "node:crypto"

import { purgeApplication } from "../../src/modules/retention/Purges.ts"
import { noVault } from "./Installation.ts"
import { asMigrator } from "./Migrator.ts"
import { freshOwner } from "./Owner.ts"
import { inRequest } from "./Request.ts"

/** The desktop entries every data release declares. */
export const desktop = {
  shortcuts: [{ id: "entries", name: "Entries", path: "/entries?sort=new#recent" }],
  commands: [{ id: "new", name: "New entry", path: "/new" }],
  widgets: [
    { id: "drafts", name: "Drafts", path: "/drafts", text: "Resume writing" },
    { id: "version", name: "Release", path: "/about", kind: "metric", value: "1.0", caption: "Stable" },
    { id: "size", name: "Download size", path: "/about", kind: "trend", value: "14 MB", points: [20, 23, 14] },
    { id: "formats", name: "Formats", path: "/import", kind: "list", rows: [{ label: "Text", value: "Markdown" }] },
    {
      id: "create",
      name: "Create",
      path: "/new",
      kind: "shortcuts",
      links: [{ id: "note", name: "Note", path: "/new?type=note" }]
    }
  ]
} as const

type Keys = { readonly privateKey: KeyObject; readonly publicKey: KeyObject }

// Signs a release of `manifest`, served from the app's own subdomain. Only a static manifest is a web-only release.
const signed = (
  { privateKey, publicKey }: Keys,
  manifest: { readonly id: string; readonly version: string; readonly profile: string }
) => {
  const utility = manifest.profile === "static"
  const descriptor = JSON.stringify({
    format: 1,
    issued: 0,
    manifest,
    manifestDigest: digestManifest(manifest),
    image: "ghcr.io/demo/" + manifest.id + "@sha256:" + "a".repeat(64),
    apiMajor: 1,
    schema: { min: 1, max: 1 },
    features: utility ? ["http"] : ["http", "postgres", "sessions"],
    version: manifest.version
  })

  return {
    signed: {
      descriptor,
      publicKey: publicKey.export({ type: "spki", format: "der" }).toString("base64url"),
      signature: sign(null, signingBytes(descriptor), privateKey).toString("base64url")
    },
    origin: "https://" + manifest.id + ".os.localhost"
  }
}

/**
 * A publisher with its own signing key that signs any manifest, granting `grants`, for releases the fixed manifests of
 * {@link publisher} cannot describe.
 */
export function signer() {
  const keys = generateKeyPairSync("ed25519")

  return (
    manifest: { readonly id: string; readonly version: string; readonly profile: string } & Record<string, unknown>,
    grants: ReadonlyArray<string>
  ) => ({ ...signed(keys, manifest), grants: [...grants] })
}

/**
 * A publisher with its own signing key. It signs releases of `slug`: a data app with sessions, or with `utility` a
 * static app with no grants. `background` adds `services.background` to the data app's grants.
 */
export function publisher(slug: string, background = false) {
  const keys = generateKeyPairSync("ed25519")
  return (version: string, utility = false) => {
    const manifest = utility ?
      {
        format: 1,
        id: slug,
        profile: "static",
        name: slug,
        description: "Test utility",
        version,
        surfaces: ["web"],
        capabilities: { required: [], optional: [] }
      } :
      {
        format: 1,
        id: slug,
        profile: "data",
        name: slug,
        description: "Test application",
        version,
        surfaces: ["web", "api"],
        desktop,
        dashboard: [{ name: "Entry reads", display: "counter", metric: "traces", operation: "read" }],
        resources: [{ name: "entry", label: "Entry" }],
        connections: [{
          slot: "inbox",
          provider: "google",
          kind: "account",
          purpose: "Read unread messages and prepare drafts for review",
          required: true,
          multiple: false,
          scope: "user",
          operations: ["google.gmail.messages.list", "google.gmail.messages.get"],
          optionalOperations: ["google.gmail.drafts.create"]
        }],
        agents: [{ name: "assistant", description: "Draft a summary", instructions: "Summarize the task" }],
        notifications: ["review"],
        intelligence: [{
          role: "summary",
          title: "Summarize",
          modes: ["text", "structured"],
          streaming: true,
          tools: false
        }],
        capabilities: {
          required: ["entries.read"],
          optional: [
            "services.background",
            "entries.write",
            "search.index",
            "intelligence.use",
            "connections.list",
            "connections.execute",
            "notifications.send",
            "agents.run",
            "sharing.documents"
          ]
        },
        database: { minimum: 2, recommended: 3, listeners: 0, workflows: 0, requiresIssuer: true },
        access: { actions: ["entries.read", "entries.write"], tester: true }
      }
    return {
      ...signed(keys, manifest),
      grants: utility ? [] : [
        "entries.read",
        "search.index",
        "intelligence.use",
        "connections.list",
        "connections.execute",
        "notifications.send",
        "agents.run",
        "sharing.documents",
        ...(background ? ["services.background"] : [])
      ]
    }
  }
}
const approval = Schema.decodeUnknownEffect(
  Schema.Struct({ id: InstallationId, publisher: Schema.String, hash: Schema.String })
)
const operationId = Schema.decodeUnknownEffect(Schema.Struct({ operation: Schema.String }))
const secret = Schema.decodeUnknownEffect(Schema.Struct({ credential: Schema.String }))

/** A signed release with the grants to plan it under, and the links and confirmations it may add to the plan. */
export type SignedRelease = ReturnType<ReturnType<typeof publisher>> & {
  readonly links?: ReadonlyArray<unknown>
  readonly confirm?: ReadonlyArray<string>
}

/**
 * Empties the catalog and makes a fresh owner, then returns deployment commands run as that owner. Cases read the
 * whole catalog, so each starts without the apps earlier cases installed.
 */
export const deployment = Effect.gen(function*() {
  yield* asMigrator(Effect.gen(function*() {
    yield* (yield* Database).delete(installations)
  }))
  const { actor } = yield* freshOwner
  const db = yield* Database
  const cleanupPending = yield* Ref.make(false)
  const transaction = <A, E, R>(work: Effect.Effect<A, E, R>) => db.transaction((tx) => inRequest(tx, actor)(work))
  const at = (now: number) => Effect.updateService(RequestContext, (request) => ({ ...request, now }))
  const anonymous = Effect.provideService(CurrentActor, undefined)
  const run = (body: unknown) =>
    transaction(execute("os.localhost", body, () => Ref.get(cleanupPending), purgeApplication, pendingWork)).pipe(
      Effect.provide(noVault)
    )

  const plan = (release: SignedRelease) => run({ action: "plan", ...release }).pipe(Effect.flatMap(approval))
  const apply = Effect.fnUntraced(function*(release: SignedRelease) {
    const approved = yield* plan(release)
    const request = { ...release, ...approved, action: "apply", credential: randomUUID() }
    const { operation } = yield* run(request).pipe(Effect.flatMap(operationId))

    return { id: approved.id, request, operation }
  })
  // Plans, applies, enrolls and activates a data release, and returns its id and the app's credential.
  const install = Effect.fnUntraced(function*(release: SignedRelease) {
    const { id, request, operation } = yield* apply(release)
    const { credential } = yield* run({ action: "enroll", id, token: request.credential }).pipe(Effect.flatMap(secret))
    for (const step of [1, 2, 3]) yield* run({ action: "progress", operation, step })
    yield* run({ action: "activate", operation })

    return { id, credential, apply: request }
  })

  return { db, actor, cleanupPending, transaction, at, anonymous, run, plan, apply, install }
})
