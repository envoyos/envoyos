/**
 * Installed apps that provide operations to each other, each with a worker, and the owner grants between them.
 */
import { assert } from "@effect/vitest"
import type { Installation } from "@envoyos/applications/Registry"
import { appLinks } from "@envoyos/applications/Schema"
import { contract } from "@envoyos/applications/Uses"
import { make } from "@envoyos/sdk/Jobs"
import { runs } from "@envoyos/workflows/Schema"
import { eq } from "drizzle-orm"
import { Effect, Schema } from "effect"
import { randomUUID } from "node:crypto"

import { seedInstallation } from "./Installation.ts"
import { installedWorker } from "./InstalledWorker.ts"

type Manifest = Installation["release"]["manifest"]

type Owner = Effect.Success<ReturnType<typeof seedInstallation>>["owner"]

const job = (name: string) =>
  make({
    name,
    version: 1,
    timeout: 300000,
    attempts: 1,
    concurrency: 4,
    capabilities: ["apps.call"],
    input: Schema.Struct({ title: Schema.String }),
    output: Schema.Struct({ id: Schema.String })
  })

const operation = (name: string, risk: "read" | "write") => ({
  name,
  version: 1,
  job: "item." + name,
  title: name,
  description: "The " + name + " operation",
  risk,
  audiences: ["apps" as const]
})

const grants = ["jobs.run", "apps.call"]

type Job = NonNullable<Manifest["jobs"]>[number]

/**
 * What a case adds to an app: more grants and jobs, manifest fields that replace the defaults, and the publisher
 * that signed it.
 */
export interface Extension {
  readonly publisher?: string
  readonly grants?: ReadonlyArray<string>
  readonly jobs?: ReadonlyArray<Job>
  readonly manifest?: Partial<Manifest>
}

/**
 * Seeds an app for `owner`, or a fresh one, that provides `lookup`, a read, and `save`, a write, and may call other
 * apps from either job. Every grant is a required capability.
 */
export const seedApp = (slug: string, owner?: Owner, extension: Extension = {}) => {
  const granted = [...grants, ...extension.grants ?? []]

  return seedInstallation({
    slug,
    name: slug,
    grants: granted,
    features: ["postgres"],
    ...(extension.publisher ? { publisher: extension.publisher } : {}),
    manifest: {
      profile: "background",
      jobs: [job("item.lookup"), job("item.save"), ...extension.jobs ?? []],
      provides: [operation("lookup", "read"), operation("save", "write")],
      ...extension.manifest,
      capabilities: { required: granted, optional: [] }
    },
    ...(owner ? { owner } : {})
  })
}

/** A seeded app with a worker that speaks the installed worker protocol for it. */
export const withWorker = (app: Effect.Success<ReturnType<typeof seedApp>>) =>
  Effect.map(installedWorker(app.installation, app.token), (worker) => ({ ...app, ...worker }))

/** A seeded app and its worker. */
export type App = Effect.Success<ReturnType<typeof withWorker>>

/** Seeds `count` apps for one owner, each with a worker. */
export const seedApps = Effect.fnUntraced(function*(count: number) {
  const first = yield* seedApp("app")
  const rest = yield* Effect.forEach(Array.from({ length: count - 1 }), () => seedApp("app", first.owner))

  return yield* Effect.forEach([first, ...rest], withWorker)
})

/** Grants `caller` the provider's operation as an owner review would, pinning the publisher and contract. */
export const grant = Effect.fnUntraced(
  function*(
    caller: Pick<App, "db" | "installation">,
    provider: Pick<App, "installation">,
    name: string,
    mode: "allow" | "ask" = "allow"
  ) {
    const link = { provider: provider.installation.slug, kind: "operation" as const, name, version: 1 }
    const [row] = yield* caller.db.insert(appLinks).values({
      caller: caller.installation.id,
      ...link,
      publisher: provider.installation.publisher,
      contract: contract(provider.installation.release.manifest, link),
      mode,
      state: "granted",
      grantedAt: 0
    }).returning()
    if (!row) return yield* Effect.die("The link was not stored")

    return row
  }
)

/** The `apps.call` resource of the provider's operation version 1. */
export const target = (provider: Pick<App, "installation">, name: string) =>
  provider.installation.slug + "/" + name + "@1"

/** A fresh `apps.call` request that waits up to `waitMs`. */
export const request = (waitMs = 0, key: string = randomUUID()) => ({
  action: "call",
  key,
  input: { title: "Agenda" },
  waitMs
})

/** Every run of the app's jobs. */
export const runsOf = (app: Pick<App, "db" | "installation">) =>
  app.db.select().from(runs).where(eq(runs.app, app.installation.id))

/** A call from a worker lease, through the worker route, answering the route's JSON body. */
export const callFrom = Effect.fnUntraced(function*(worker: App, lease: unknown, resource: string) {
  const { id, generation } = yield* Schema.decodeUnknownEffect(
    Schema.Struct({ id: Schema.String, generation: Schema.Int })
  )(
    lease
  )
  const response = yield* worker.post({
    _tag: "Service",
    capability: "apps.call",
    resource,
    payload: request(),
    id,
    generation
  })
  assert.strictEqual(response.status, 200)

  return yield* Effect.promise(() => response.json())
})
