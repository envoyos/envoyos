/**
 * How the extension's captures are going for each of the user's accounts: when one last arrived, and which of X's
 * operations failed to parse.
 *
 * @since 0.0.1
 */
import * as Effect from "effect/Effect"
import * as Schema from "effect/Schema"
import { AccountId } from "../Ids.ts"
import { OperationDrift } from "./Drift.ts"

/**
 * How long capture health looks back.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const CAPTURE_HEALTH_DAYS = 7

/**
 * One of X's operations as parsing met it: how many responses it read, how many failed, and the first failure's path
 * and reason.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const OperationHealth = Schema.Struct({
  operation: Schema.String,
  responses: Schema.Int,
  failures: Schema.Int,
  firstFailure: Schema.NullOr(Schema.String)
})

/**
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type OperationHealth = typeof OperationHealth.Type

/**
 * An account's captures over the last {@link CAPTURE_HEALTH_DAYS} days: when the last one arrived (ever), how many
 * arrived, and the operations with failures, most failures first.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const AccountCaptureHealth = Schema.Struct({
  accountId: AccountId,
  lastCaptureAt: Schema.NullOr(Schema.DateTimeUtc),
  captures: Schema.Int,
  failing: Schema.Array(OperationHealth)
})

/**
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type AccountCaptureHealth = typeof AccountCaptureHealth.Type

/**
 * A request of X's API tide doesn't read, as the extension reported it on pages tide reads: how often, the page kinds
 * and paths, X's query id, the variables' names, and when first and last seen. An operation X renamed shows up here.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const UnknownOperation = Schema.Struct({
  operation: Schema.String,
  count: Schema.Int,
  pageKinds: Schema.Array(Schema.String),
  pagePaths: Schema.Array(Schema.String),
  queryId: Schema.NullOr(Schema.String),
  variableKeys: Schema.Array(Schema.String),
  firstSeenAt: Schema.DateTimeUtc,
  lastSeenAt: Schema.DateTimeUtc
})

/**
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type UnknownOperation = typeof UnknownOperation.Type

/**
 * The user's capture health: each active account's, the batches that failed to parse at all, and the batches from
 * an X account they haven't added (`unattributed`), over the last {@link CAPTURE_HEALTH_DAYS} days; the operations
 * whose latest captures had failures (`drift`: broken or not), requests of operations tide doesn't know on pages it
 * reads (`unknown`), and the batches parsed only in part (`partial`) or holding records tide couldn't read
 * (`quarantined`).
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export class CaptureHealth
  extends Schema.Class<CaptureHealth>("@envoyos/tide-domain/capture/CaptureHealth/CaptureHealth")({
    accounts: Schema.Array(AccountCaptureHealth),
    failed: Schema.Int,
    unattributed: Schema.Int,
    drift: Schema.Array(OperationDrift).pipe(
      Schema.withDecodingDefaultKey(Effect.succeed([])),
      Schema.withConstructorDefault(Effect.succeed([]))
    ),
    unknown: Schema.Array(UnknownOperation).pipe(
      Schema.withDecodingDefaultKey(Effect.succeed([])),
      Schema.withConstructorDefault(Effect.succeed([]))
    ),
    partial: Schema.Int.pipe(
      Schema.withDecodingDefaultKey(Effect.succeed(0)),
      Schema.withConstructorDefault(Effect.succeed(0))
    ),
    quarantined: Schema.Int.pipe(
      Schema.withDecodingDefaultKey(Effect.succeed(0)),
      Schema.withConstructorDefault(Effect.succeed(0))
    )
  })
{}
