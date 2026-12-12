/**
 * What the extension uploads: a batch of records captured while someone browses X, each tagged with the X account
 * signed in when it happened (a batch can span an account switch). Responses carry X's own JSON; the rest describe
 * what was on screen and what was done.
 *
 * @since 0.0.1
 */
import * as Effect from "effect/Effect"
import * as Schema from "effect/Schema"
import { CaptureId, RequestId, XPostId, XUserId } from "../Ids.ts"

/** Milliseconds since the epoch, as the browser's clock gave them. */
const EpochMillis = Schema.Int.check(Schema.isGreaterThanOrEqualTo(0))

const signedIn = {
  capturedAt: EpochMillis,
  /** The X account signed in (X's `twid` cookie, which holds only the account's id). */
  viewerId: Schema.NullOr(XUserId),
  /** Its handle, from the page's own profile link, when the extension could read it. */
  viewerHandle: Schema.optionalKey(Schema.String),
  /** The extension's version that captured it; missing on records from builds before 2026-12-11. */
  extensionVersion: Schema.optionalKey(Schema.String),
  /** The version of the record's own shape ({@link RECORD_VERSION}); missing means 1. */
  recordVersion: Schema.optionalKey(Schema.Int)
}

/**
 * The version of the records the extension writes: 2 added `extensionVersion`, `recordVersion`, a response's `queryId`
 * and `path`, and `unknown` records.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const RECORD_VERSION = 2

/**
 * A response of X's web API: the operation (a GraphQL operation's name, or a REST path), what the request asked
 * (GraphQL `variables`, or a REST write's form body), and the response body as X sent it. Never a request's headers:
 * the extension doesn't record them (cookies and tokens live there).
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const ResponseRecord = Schema.Struct({
  kind: Schema.Literal("response"),
  operation: Schema.String,
  method: Schema.String,
  status: Schema.Int,
  /** A GraphQL request's variables: what a like, a reply or a search was about. */
  variables: Schema.optionalKey(Schema.Record(Schema.String, Schema.Unknown)),
  /** A REST write's form body, as text or already split into fields. */
  requestBody: Schema.optionalKey(Schema.Unknown),
  /** The body as JSON text; empty when the extension left it out for its size (`bodyChars`). */
  body: Schema.String,
  /** Set only when the body was left out: how many characters it had. */
  bodyChars: Schema.optionalKey(Schema.Int),
  pageUrl: Schema.optionalKey(Schema.String),
  /** X's id for the GraphQL query's current text (`/graphql/<queryId>/<operation>`): it changes when X changes it. */
  queryId: Schema.optionalKey(Schema.String),
  /** The request's path, without its query. */
  path: Schema.optionalKey(Schema.String),
  ...signedIn
})

/**
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export type ResponseRecord = typeof ResponseRecord.Type

/**
 * A record of what was on screen or done: a page opened (`nav`), posts that stayed on screen and for how long
 * (`seen`), or an action in X's interface (`ui`). Parsed from phase 7.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const BrowsingRecord = Schema.Union([
  Schema.Struct({
    kind: Schema.Literal("nav"),
    url: Schema.String,
    /** `load`, `pushState`, `replaceState` or `popstate`. */
    how: Schema.String,
    ...signedIn
  }),
  Schema.Struct({
    kind: Schema.Literal("seen"),
    posts: Schema.Array(Schema.Struct({
      postId: XPostId,
      dwellMs: EpochMillis,
      at: EpochMillis,
      pageUrl: Schema.optionalKey(Schema.String)
    })),
    ...signedIn
  }),
  Schema.Struct({
    kind: Schema.Literal("ui"),
    /** X's `data-testid` of what was clicked, or a kind (`video:play`, `tab:hidden`, `menu:Copy link`, `copy`). */
    action: Schema.String,
    at: Schema.optionalKey(EpochMillis),
    pageUrl: Schema.optionalKey(Schema.String),
    /** The post the action was on, and its author's handle. */
    post: Schema.optionalKey(Schema.Struct({ id: XPostId, author: Schema.optionalKey(Schema.String) })),
    /** What was clicked: its test id, role, accessible label, visible text and link. */
    target: Schema.optionalKey(Schema.Struct({
      testId: Schema.optionalKey(Schema.String),
      role: Schema.optionalKey(Schema.String),
      label: Schema.optionalKey(Schema.String),
      text: Schema.optionalKey(Schema.String),
      href: Schema.optionalKey(Schema.String)
    })),
    /** A video's position and length, in seconds. */
    positionS: Schema.optionalKey(Schema.Number),
    durationS: Schema.optionalKey(Schema.Number),
    ...signedIn
  })
])

/**
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export type BrowsingRecord = typeof BrowsingRecord.Type

/**
 * A request of X's API that tide doesn't read, reported so a renamed operation shows up instead of vanishing: only its
 * name, method, status, size (from `content-length`, when X sent one), X's query id, the names of its variables (never
 * their values) and the page's path (never its query). Never its body, and never for an operation or a page tide must
 * never keep (messages, settings, sign-in, payments, tokens).
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const UnknownOperationRecord = Schema.Struct({
  kind: Schema.Literal("unknown"),
  operation: Schema.String,
  method: Schema.String,
  status: Schema.Int,
  bytes: Schema.NullOr(Schema.Int),
  queryId: Schema.optionalKey(Schema.String),
  variableKeys: Schema.optionalKey(Schema.Array(Schema.String)),
  pagePath: Schema.String,
  ...signedIn
})

/**
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export type UnknownOperationRecord = typeof UnknownOperationRecord.Type

/**
 * Any record the extension uploads.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const CaptureRecord = Schema.Union([ResponseRecord, BrowsingRecord, UnknownOperationRecord])

/**
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export type CaptureRecord = typeof CaptureRecord.Type

/**
 * The most records a batch may hold.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const MAX_BATCH_RECORDS = 5000

/**
 * A batch the extension uploads. `batchId` makes the upload idempotent: the same batch twice is stored once.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const CaptureBatch = Schema.Struct({
  batchId: RequestId,
  /** The extension's version, for telling parse failures apart by build. */
  extension: Schema.String,
  /**
   * The browser's clock when the batch was sent: how far it is from tide's is how far each record's time is off.
   * Missing from builds before 2026-12-11.
   */
  sentAt: Schema.optionalKey(EpochMillis),
  records: Schema.Array(CaptureRecord).check(
    Schema.isMinLength(1),
    Schema.isMaxLength(MAX_BATCH_RECORDS)
  )
}).pipe(Schema.annotate({ identifier: "@envoyos/tide-domain/capture/Capture/CaptureBatch" }))

/**
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export type CaptureBatch = typeof CaptureBatch.Type

/**
 * What an upload kept: the capture it was stored as, and how many records were kept, dropped (operations tide doesn't
 * read) or refused (operations tide must never keep: messages, tokens, settings), and of those kept, how many tide
 * couldn't read as records. `duplicate` when the batch was stored before.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export class IngestReceipt extends Schema.Class<IngestReceipt>("@envoyos/tide-domain/capture/Capture/IngestReceipt")({
  captureId: CaptureId,
  kept: Schema.Int,
  dropped: Schema.Int,
  refused: Schema.Int,
  duplicate: Schema.Boolean,
  /** Records kept as they came because tide couldn't read them as records (a newer extension, a damaged one). */
  quarantined: Schema.Int.pipe(
    Schema.withDecodingDefaultKey(Effect.succeed(0)),
    Schema.withConstructorDefault(Effect.succeed(0))
  )
}) {}
