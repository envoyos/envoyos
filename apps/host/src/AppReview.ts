/**
 * Turn a verified release into an expiring plan with live host constraints.
 * @stability unstable
 * @since 0.0.1
 */
import type { Release } from "@envoyos/applications/Release"
import type { DeploymentRequest, Review } from "@envoyos/protocol/Agent"
import { Clock, Effect, FileSystem, Schema } from "effect"

import { deployApplication } from "./AppLifecycle.ts"
import type { OperatorHost } from "./AppOperator.ts"
import { readSigned } from "./AppRelease.ts"
import { tidePublisher } from "./AppSettings.ts"
import { active } from "./AppState.ts"
import { capacityCheck } from "./DiagnosticsHost.ts"
import { checkDns } from "./DomainDns.ts"
import { latest } from "./Feed.ts"
import { HostPrecondition, HostStateInvalid, HostUsage, ReleaseRejected } from "./HostError.ts"
import { directory } from "./PointRecords.ts"
import { proveApp } from "./RouteProof.ts"
import { currentAddress } from "./Setup.ts"
import { writeText } from "./StateFile.ts"

const copy = (from: string, to: string) =>
  Effect.gen(function*() {
    const fs = yield* FileSystem.FileSystem

    yield* fs.copyFile(from, to)
  }).pipe(
    Effect.mapError(() =>
      new HostStateInvalid({
        message: "Cannot copy " + from + " to " + to + " in the installation directory.",
        file: from
      })
    )
  )

/**
 * Default deployment options for a reviewed release.
 * @internal
 */
export const defaults = {
  origin: "",
  grant: "",
  manual: false,
  port: undefined,
  publisher: "",
  plan: false,
  apply: "",
  finish: false,
  abort: false,
  update: false
}

/**
 * Where the agent image keeps the bundled Tide release.
 * @internal
 */
export const bundledCatalog = "/opt/tide.json"

// The host makes generated secrets and extension origins itself. Any other required setting, and any link to another
// app, needs an answer only the owner has.
const needsAnswer = ({ settings = [], uses = [] }: Release["manifest"]) =>
  uses.length > 0 ||
  settings.some((field) => field.required && !field.generated && field.kind !== "extension-origin")

/**
 * The bundled Tide release, checked against its publisher.
 * @internal
 */
export const catalog = Effect.fn("Applications.catalog")(function*(
  file: string = bundledCatalog,
  trusted: string = tidePublisher
) {
  const { release, publisher, digest } = yield* readSigned(file)
  const { id: slug, name, description, version, capabilities, database } = release.manifest
  if (slug !== "tide" || publisher !== trusted) {
    return yield* new ReleaseRejected({
      message: "The bundled Tide catalog is not signed by the Tide publisher.",
      reason: "Catalog"
    })
  }

  return [{
    slug,
    name,
    description,
    version,
    publisher,
    refresh: !database,
    ...database && !needsAnswer(release.manifest) && { install: { digest, ...capabilities } }
  }]
})

/**
 * The catalog the agent offers. A bundled release this platform rejects is logged and left out, so the agent still
 * starts and only the Tide offer is missing.
 * @internal
 */
export const offered = (file: string = bundledCatalog) =>
  catalog(file).pipe(
    Effect.catch((error) =>
      Effect.logWarning("The bundled Tide catalog was rejected, so Tide is not offered.", error).pipe(
        Effect.as([])
      )
    )
  )

/**
 * Review a release request and store the plan the owner approves.
 * @internal
 */
export const review = Effect.fnUntraced(
  function*(host: OperatorHost, request: Extract<typeof DeploymentRequest.Type, { action: "review" }>) {
    const fs = yield* FileSystem.FileSystem
    const file = "review.json"
    if (request.source === "tide") {
      const [item] = yield* catalog()
      if (!item.refresh) yield* copy(bundledCatalog, file)
      else {
        const next = yield* latest("envoyos/tide", "tide", tidePublisher, item.version, "manual").pipe(
          Effect.mapError(() =>
            new ReleaseRejected({
              message: "Could not verify a newer Tide release. Import a signed release.json with a database profile.",
              reason: "Catalog"
            })
          )
        )
        if (!next?.release.manifest.database) {
          return yield* new ReleaseRejected({
            message: "The bundled Tide version lacks database requirements. Import a newer signed release.json.",
            reason: "Catalog"
          })
        }
        yield* writeText(file, next.source)
      }
    } else if (/^review:[a-f0-9]{64}$/.test(request.source)) {
      yield* copy(request.source.slice(7) + ".json", file)
    } else if (/^update:[a-f0-9]{64}$/.test(request.source)) {
      yield* copy("updates/" + request.source.slice(7) + ".json", file)
    } else yield* writeText(file, request.source)
    const { release, publisher, digest } = yield* readSigned(file)
    const { id: slug, name, version, description, capabilities } = release.manifest
    const fields = release.manifest.settings ?? []
    if (request.grants.some((grant) => !capabilities.optional.includes(grant))) {
      return yield* new HostUsage({ message: "Choose declared optional grants only." })
    }
    const origin = "https://" + (request.label || slug) + "." + host.domain
    const expires = (yield* Clock.currentTimeMillis) + 600000
    let result: Omit<typeof Review.Type, "route" | "freeDiskMiB" | "requiredDiskMiB"> | undefined
    yield* deployApplication(host, {
      ...defaults,
      file,
      plan: true,
      grant: request.grants.join(","),
      ...request.links && { links: request.links },
      ...request.confirm && { confirm: request.confirm },
      origin,
      onPlan: (plan, approval, links) => {
        result = {
          id: plan.deployment.id,
          schema: release.schema,
          connections: plan.connections,
          digest,
          cpu: plan.cpu,
          memoryMiB: plan.memoryMiB,
          ...release.manifest.outbound ? { outbound: release.manifest.outbound } : {},
          minimumPool: release.manifest.database?.minimum ?? 0,
          recommendedPool: release.manifest.database?.recommended ?? 0,
          resources: (release.manifest.resources ?? []).map((resource) => resource.label),
          reinstall: false,
          slug,
          name,
          version,
          description,
          fields,
          origin,
          approval,
          publisher,
          expires,
          revision: plan.revision,
          update: false,
          official: slug === "tide" && publisher === tidePublisher,
          image: release.image,
          ...capabilities,
          grants: plan.grants,
          previous: [],
          uses: links.uses,
          requests: links.requests,
          confirm: links.confirm,
          warnings: links.warnings
        }
      }
    })
    if (!result) return yield* new HostStateInvalid({ message: "Could not prepare the deployment." })
    const previous = yield* active(directory(host, result.id))
    const row = result.revision > 0
      ? yield* Schema.decodeUnknownEffect(
        Schema.Struct({ grants: Schema.Array(Schema.String), status: Schema.String })
      )(
        yield* host.request({ action: "doctor", slug })
      ).pipe(Effect.mapError(() => new HostStateInvalid({ message: "Unexpected application operator response." })))
      : undefined
    if (previous && previous.app.origin !== origin) {
      return yield* new HostUsage({ message: "Keep the existing origin during an update." })
    }
    const stopped = directory(host, result.id) + "/stopped"
    const paused = yield* fs.exists(stopped).pipe(
      Effect.mapError(() =>
        new HostStateInvalid({ message: "Cannot read " + stopped + " in the installation directory.", file: stopped })
      )
    )
    if (paused) {
      return yield* new HostPrecondition({
        message: "Start the paused application before reviewing an update.",
        next: "Start the application."
      })
    }
    const space = yield* capacityCheck(host, result.id, result.connections === 0)
    const previousSchema = previous ? (yield* readSigned(previous.dir + "/release.json")).release.schema : undefined
    const address = yield* currentAddress
    if (address.domain !== host.domain || host.domain === "workspace.localhost") {
      return yield* new HostPrecondition({
        message: "Connect your workspace domain in Console before installing applications.",
        next: "Connect a workspace domain in Console."
      })
    }
    const managed = !previous && address.transport === "managed"
    if (managed) {
      yield* checkDns(address, [new URL(origin).hostname.split(".")[0]!], slug)
    } else yield* proveApp(host, origin)

    yield* copy(file, result.approval + ".json")
    return {
      ...result,
      ...space,
      ...previousSchema ? { previousSchema } : {},
      route: managed ? "managed" as const : "verified" as const,
      update: !!previous,
      previous: row?.grants ?? [],
      reinstall: row?.status === "removed",
      ...previous?.app.outbound ? { previousOutbound: previous.app.outbound } : {}
    }
  }
)
