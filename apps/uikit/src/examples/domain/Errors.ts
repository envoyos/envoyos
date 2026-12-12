/**
 * The errors every endpoint may return. Each carries its HTTP status, so the server encodes it and the typed client
 * decodes it back into the same class.
 *
 * @since 0.0.1
 */
import * as Schema from "effect/Schema"

/**
 * No valid session or device token: signed out, expired, or revoked.
 *
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class Unauthenticated
  extends Schema.TaggedError<Unauthenticated>("@envoyos/uikit/examples/domain/Errors/Unauthenticated")(
    "Unauthenticated",
    {},
    { httpApiStatus: 401 }
  )
{}

/**
 * Known caller, refused: a device token without the scope the endpoint needs (`missingScope`), a browser write from
 * another origin (`originNotAllowed`), an invite that is unknown, used or expired (`inviteInvalid`), or a device token
 * calling what only a signed-in browser may (`sessionRequired`: devices, sessions), or an agent making a change only the
 * owner may make (`ownerOnly`: accepting a brief).
 *
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class Forbidden extends Schema.TaggedError<Forbidden>("@envoyos/uikit/examples/domain/Errors/Forbidden")(
  "Forbidden",
  {
    reason: Schema.Literals([
      "missingScope",
      "originNotAllowed",
      "inviteInvalid",
      "sessionRequired",
      "deviceRequired",
      "ownerOnly"
    ])
  },
  { httpApiStatus: 403 }
) {}

/**
 * A passkey's answer did not verify: a passkey tide doesn't know, a challenge used, expired or unknown, a signature
 * that doesn't check, or a counter that went backwards (a cloned authenticator).
 *
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class SignatureRejected
  extends Schema.TaggedError<SignatureRejected>("@envoyos/uikit/examples/domain/Errors/SignatureRejected")(
    "SignatureRejected",
    { reason: Schema.Literals(["unknownPasskey", "challenge", "invalid", "counter"]) },
    { httpApiStatus: 403 }
  )
{}

/**
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class NotFound extends Schema.TaggedError<NotFound>("@envoyos/uikit/examples/domain/Errors/NotFound")(
  "NotFound",
  { resource: Schema.String, id: Schema.String },
  { httpApiStatus: 404 }
) {}

/**
 * A field the schema accepts but the request can't use: missing where it's needed, out of range, invalid, or not
 * allowed in this state.
 *
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class InvalidRequest
  extends Schema.TaggedError<InvalidRequest>("@envoyos/uikit/examples/domain/Errors/InvalidRequest")(
    "InvalidRequest",
    {
      field: Schema.String,
      problem: Schema.Literals(["missing", "outOfRange", "invalid", "notAllowed"]),
      /** The value to send instead, when there is one (an experiment's arm to write for). */
      expected: Schema.optionalKey(Schema.String)
    },
    { httpApiStatus: 400 }
  )
{}

/**
 * The request clashes with what is stored: a request id reused for a different write, an update based on an older
 * version, an X account the user already added, the user's account limit reached, their device limit reached, a
 * suggestion's status not allowing the move, a draft holding its four images, the user's storage full, a passkey
 * already added, the user's last passkey (never removed), no Telegram chat linked, or a memory field (an account's brief
 * field, a person's reply rule) taken by another active entry written at the same moment (`fieldTaken`: retry), a
 * suggestion already open for the same account and post (`openTarget`, with that one's `existingId`), an author's
 * revision of a suggestion the owner edited (`editedByOwner`), or a skip older than the restore window
 * (`restoreWindowPassed`).
 *
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class Conflict extends Schema.TaggedError<Conflict>("@envoyos/uikit/examples/domain/Errors/Conflict")(
  "Conflict",
  {
    reason: Schema.Literals([
      "requestIdReused",
      "staleUpdate",
      "accountExists",
      "accountLimit",
      "deviceLimit",
      "statusNotAllowed",
      "mediaLimit",
      "storageFull",
      "passkeyExists",
      "lastPasskey",
      "telegramNotLinked",
      "fieldTaken",
      "openTarget",
      "editedByOwner",
      "restoreWindowPassed",
      "experimentRunning"
    ]),
    existingId: Schema.optionalKey(Schema.String)
  },
  { httpApiStatus: 409 }
) {}

/**
 * An agent tried to make a proposed preference or lesson active before enough consistent signals back it: it has
 * `seenCount` and needs `needed`. Reinforce it with more evidence first.
 *
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class NotEnoughSignals
  extends Schema.TaggedError<NotEnoughSignals>("@envoyos/uikit/examples/domain/Errors/NotEnoughSignals")(
    "NotEnoughSignals",
    { id: Schema.String, seenCount: Schema.Int, needed: Schema.Int },
    { httpApiStatus: 409 }
  )
{}

/**
 * A cycle is already running for this user, started at `startedAt` and not yet 3 hours old: wait for it to finish
 * instead of starting another.
 *
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class CycleRunning
  extends Schema.TaggedError<CycleRunning>("@envoyos/uikit/examples/domain/Errors/CycleRunning")(
    "CycleRunning",
    { cycleId: Schema.String, startedAt: Schema.DateTimeUtc },
    { httpApiStatus: 409 }
  )
{}

/**
 * The client was built against another contract version; it should reload (the web app) or update (the extension).
 *
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class ClientOutdated
  extends Schema.TaggedError<ClientOutdated>("@envoyos/uikit/examples/domain/Errors/ClientOutdated")(
    "ClientOutdated",
    { serverVersion: Schema.Int },
    { httpApiStatus: 426 }
  )
{}

/**
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class RateLimited extends Schema.TaggedError<RateLimited>("@envoyos/uikit/examples/domain/Errors/RateLimited")(
  "RateLimited",
  { retryAfterSeconds: Schema.Int },
  { httpApiStatus: 429 }
) {}

/**
 * An unexpected failure on the server. The request id finds its logs.
 *
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class Internal extends Schema.TaggedError<Internal>("@envoyos/uikit/examples/domain/Errors/Internal")(
  "Internal",
  { requestId: Schema.String },
  { httpApiStatus: 500 }
) {}

/**
 * A dependency (the database, Telegram, a media download) is down; retrying later can succeed.
 *
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class Unavailable extends Schema.TaggedError<Unavailable>("@envoyos/uikit/examples/domain/Errors/Unavailable")(
  "Unavailable",
  {
    dependency: Schema.Literals(["database", "telegram", "media"]),
    retryAfterSeconds: Schema.NullOr(Schema.Int)
  },
  { httpApiStatus: 503 }
) {}

/**
 * The server's models aren't set up: it has no Anthropic key, so Ask and the model jobs don't run.
 *
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class ModelsOff extends Schema.TaggedError<ModelsOff>("@envoyos/uikit/examples/domain/Errors/ModelsOff")(
  "ModelsOff",
  { message: Schema.String },
  { httpApiStatus: 503 }
) {}

/**
 * The server's models used the user's budget: an owner-facing call that can't answer in words waits until the day's
 * cap resets (`tomorrow`) or the month's (`nextMonth`).
 *
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class OverBudget extends Schema.TaggedError<OverBudget>("@envoyos/uikit/examples/domain/Errors/OverBudget")(
  "OverBudget",
  { until: Schema.Literals(["tomorrow", "nextMonth"]) },
  { httpApiStatus: 429 }
) {}

/**
 * Whether retrying the same request later can succeed.
 *
 * **Example** (Only waiting helps)
 *
 * ```ts import.meta.vitest
 * import { assert } from "@effect/vitest"
 * import { isRetryable, NotFound, RateLimited } from "./Errors.ts"
 *
 * assert.isTrue(isRetryable(RateLimited.make({ retryAfterSeconds: 30 })))
 * assert.isFalse(isRetryable(NotFound.make({ resource: "account", id: "x" })))
 * ```
 *
 * @stability unstable
 * @category predicates
 * @since 0.0.1
 */
export const isRetryable = (error: unknown): boolean => error instanceof Unavailable || error instanceof RateLimited
