/**
 * Recover only a point belonging to the kit that was inspected on this blank host.
 * @stability unstable
 * @since 0.0.1
 */
import { minimumPasswordLength } from "@envoyos/protocol/Identity"
import { Effect, FileSystem, Redacted, Schema } from "effect"

import { openKit } from "./BrowserKit.ts"
import { docker } from "./Docker.ts"
import { HostStateInvalid, HostUsage, RecoveryRefused } from "./HostError.ts"
import { effectiveHome, installation } from "./Installation.ts"
import { operate } from "./Lifecycle.ts"
import { recoverKit, recoveryRelease, stageKit } from "./RecoverKit.ts"
import { runtime } from "./Runtime.ts"

const snapshot = Schema.String.check(Schema.isPattern(/^[0-9a-f]{64}$/))
const points = Schema.Array(Schema.Struct({
  id: snapshot,
  at: Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 8640000000000000 })),
  bytes: Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)),
  generation: Schema.String.check(Schema.isUUID()),
  apps: Schema.Array(
    Schema.Struct({ slug: Schema.String, version: Schema.NullOr(Schema.String), digest: Schema.String })
  )
}))

const approval = Schema.fromJsonString(Schema.Struct({
  snapshot,
  address: Schema.NonEmptyString,
  fenced: Schema.Literal(true),
  cutover: Schema.Literal(true),
  username: Schema.String.check(Schema.isPattern(/^[a-zA-Z0-9][a-zA-Z0-9._-]{2,31}$/)),
  password: Schema.String.check(Schema.isMaxLength(128)),
  confirm: Schema.String
}))

/**
 * Check an owner's recovery decision against the previewed points.
 * @internal
 */
export const authorizeRecovery = Effect.fnUntraced(function*(
  text: string,
  preview: { address: string; points: typeof points.Type }
) {
  const input = yield* Schema.decodeUnknownEffect(approval, { onExcessProperty: "error" })(text).pipe(
    Effect.mapError(() =>
      new RecoveryRefused({
        message: "Confirm the old host is offline, the snapshot and the new owner credentials.",
        reason: "Unfenced"
      })
    )
  )
  if (input.address !== preview.address || !preview.points.some((row) => row.id === input.snapshot)) {
    return yield* new HostUsage({
      message: "Select a point from the current preview and type the exact workspace address."
    })
  }
  if (
    input.password !== input.confirm || [...input.password].length < minimumPasswordLength ||
    /[\uD800-\uDFFF]/u.test(input.password)
  ) {
    return yield* new HostUsage({
      message: `Enter the same new password twice. Use ${minimumPasswordLength} to 128 characters.`
    })
  }

  return {
    snapshot: input.snapshot,
    fenced: input.fenced,
    owner: { username: input.username, password: Redacted.make(input.password) }
  }
})

/**
 * The recovery points in a kit.
 * @internal
 */
export const listPoints = Effect.fnUntraced(function*(
  kit: Redacted.Redacted<Buffer>,
  source: { manifest: string; key: string }
) {
  const signed = yield* recoveryRelease(source.manifest, source.key)
  const { work, host } = yield* stageKit(kit, signed)
  const fs = yield* FileSystem.FileSystem
  const generation = (yield* fs.readFileString(work + "/state/managed/evidence/generation").pipe(
    Effect.mapError(() =>
      new HostStateInvalid({
        message: "The recovery kit has no installation generation.",
        file: "state/managed/evidence/generation"
      })
    )
  )).trim()

  // Inspect before allocating any Compose resources. All archives and inputs remain read-only.
  const raw = yield* docker([
    "run",
    "--rm",
    "--read-only",
    "--user",
    "postgres",
    "--cap-drop=ALL",
    "--security-opt=no-new-privileges:true",
    "--tmpfs",
    "/var/lib/postgresql:uid=999,gid=999,size=128m",
    "--tmpfs",
    "/tmp:size=32m",
    "-v",
    work + "/secrets/backup_password:/keys/backup/backup_password:ro",
    "-v",
    work + "/secrets/archive_key:/keys/backup/archive_key:ro",
    "-v",
    work + "/state/providers:/providers:ro",
    "-v",
    work + "/state/managed/evidence:/evidence:ro",
    "-e",
    "RECOVERY_REMOTE=1",
    signed.release.images.maintenance,
    "backup",
    "points"
  ]).pipe(Effect.mapError((error) =>
    error.reason === "Exit"
      ? new RecoveryRefused({
        message: "Cannot read the off-site repository. Check its availability and this kit's keys.",
        reason: "Mismatch"
      })
      : error
  ))
  const rows = yield* Schema.decodeUnknownEffect(Schema.fromJsonString(points))(raw).pipe(
    Effect.mapError(() => new HostStateInvalid({ message: "The off-site repository listed invalid recovery points." }))
  )
  const matching = rows.filter((point) => point.generation === generation)
  if (!matching.length) {
    return yield* new RecoveryRefused({
      message: "No recovery point matches this kit. Check your saved kits.",
      reason: "Missing"
    })
  }

  return { address: effectiveHome(host), version: host.active.version, points: matching }
}, Effect.scoped)

/**
 * Read a kit upload and list its recovery points.
 * @internal
 */
export const inspectKit = Effect.fnUntraced(function*(
  body: Buffer,
  source: { manifest: string; key: string }
) {
  const separator = body.indexOf(10)
  if (separator < 1 || separator > 4096) return yield* new HostUsage({ message: "Enter the recovery passphrase." })

  const password = Redacted.make(body.toString("utf8", 0, separator))
  const bytes = yield* openKit(body.subarray(separator + 1), password)
  const kit = Redacted.make(bytes)

  const preview = yield* listPoints(kit, source).pipe(Effect.onError(() => Effect.sync(() => bytes.fill(0))))

  return { kit, preview }
})

/**
 * Replace this host with the installation in a kit.
 * @internal
 */
export const replaceHost = Effect.fnUntraced(function*(
  source: { manifest: string; key: string },
  kit: Redacted.Redacted<Buffer>,
  decision: Effect.Success<ReturnType<typeof authorizeRecovery>>
) {
  yield* recoverKit({ ...source, ...decision, kit, archive: "" }).pipe(Effect.scoped)

  const host = yield* installation
  if (!host.state) {
    return yield* new HostStateInvalid({ message: "The restored installation is missing.", file: "state.json" })
  }
  const stack = yield* runtime(host, host.state.current)

  // Keep the verified replacement intact but stop the project if public startup fails.
  yield* operate(host, { action: "start" }).pipe(
    Effect.onError(() => stack.compose(["stop"]).pipe(Effect.orDie))
  )
})
