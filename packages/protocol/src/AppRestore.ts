/**
 * Private host-to-operator requests. Only the redacted receipt goes to Console.
 * @stability unstable
 * @since 0.0.1
 */
import { InstallationId, Uuid } from "@envoyos/sdk/Identifiers"
import { RestoreWork, Submission, Timer } from "@envoyos/sdk/Jobs"
import { Schema } from "effect"

import { RestoreReceipt } from "./AppPoints.ts"

const uuid = Uuid

/**
 * A restore the owner approved that the host has not finished.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const PendingIntent = Schema.Struct({
  id: uuid,
  installation: InstallationId,
  owner: uuid,
  revision: Schema.Int,
  request: Submission
})

/**
 * Describe permitted work and held references without disclosing user records to Console.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const RestorePlan = Schema.Struct({
  timers: Schema.Array(Timer),
  blocked: Schema.Array(Schema.String),
  acknowledged: Schema.Array(Schema.Struct({ id: uuid, run: uuid })),
  pending: Schema.Array(uuid),
  quarantined: Schema.Int
})

// `credential` is the SHA-256 of the restored app's new credential and `proofKey` the key derived from it
// (`proofKeyDomain` in `@envoyos/sdk/Installation`), both in base64url. Core keeps only the digest and a sealed key.
const target = {
  receipt: RestoreReceipt,
  digest: Schema.NonEmptyString,
  credential: Schema.String.check(Schema.isPattern(/^[A-Za-z0-9_-]{43}$/)),
  proofKey: Schema.String.check(Schema.isPattern(/^[A-Za-z0-9_-]{43}$/))
}

/**
 * Fence, inspect and activate a restore from the private host operator.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const RestoreCommand = Schema.Union([
  Schema.Struct({ ...target, action: Schema.Literal("freezeRestore") }),
  Schema.Struct({
    ...target,
    action: Schema.Literal("reviewRestore"),
    work: Schema.Array(RestoreWork).check(Schema.isMaxLength(512)),
    intents: Schema.Array(PendingIntent).check(Schema.isMaxLength(512))
  }),
  Schema.Struct({
    ...target,
    action: Schema.Literal("activateRestore"),
    blocked: Schema.Array(Schema.String),
    stopped: Schema.Boolean,
    timers: Schema.Array(Timer)
  })
])

/**
 * Re-exported from `@envoyos/sdk/Jobs` so the host reads the restore envelope from one module.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export { RestoreWork }
