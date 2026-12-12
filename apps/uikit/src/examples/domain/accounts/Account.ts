/**
 * The X accounts a user manages in tide: a handle, a colour and a role. What each is for lives in its brief, in memory.
 * Its name and avatar come from captured X profiles, its best posts and times from the read models.
 *
 * @since 0.0.1
 */
import * as Effect from "effect/Effect"
import * as Schema from "effect/Schema"
import { AccountId, UserId, XUserId } from "../Ids.ts"

/**
 * A handle on X, without the `@`: 1 to 15 letters, digits or underscores.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Handle = Schema.String.check(Schema.isPattern(/^[A-Za-z0-9_]{1,15}$/)).pipe(
  Schema.annotate({ identifier: "@envoyos/uikit/examples/domain/accounts/Account/Handle" })
)

/**
 * The colour that marks an account across the app, as lowercase `#rrggbb`.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const AccountColour = Schema.String.check(Schema.isPattern(/^#[0-9a-f]{6}$/)).pipe(
  Schema.annotate({ identifier: "@envoyos/uikit/examples/domain/accounts/Account/AccountColour" })
)

/**
 * The colours an account can take, each distinct beside the others in lists and on the calendar.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const accountColours: ReadonlyArray<{ readonly value: string; readonly name: string }> = [
  { value: "#6461e8", name: "Iris" },
  { value: "#e5484d", name: "Red" },
  { value: "#f76b15", name: "Orange" },
  { value: "#ffb224", name: "Amber" },
  { value: "#46a758", name: "Green" },
  { value: "#12a594", name: "Teal" },
  { value: "#0090ff", name: "Blue" },
  { value: "#d6409f", name: "Pink" },
  { value: "#8e4ec6", name: "Purple" },
  { value: "#7c7d82", name: "Grey" }
]

/**
 * The first of {@link accountColours} none of `taken` uses, for a new account; the first of all once every one is
 * used.
 *
 * **Example** (The next free colour)
 *
 * ```ts import.meta.vitest
 * import { assert } from "@effect/vitest"
 * import { nextColour } from "./Account.ts"
 *
 * assert.strictEqual(nextColour(["#6461e8", "#e5484d"]), "#f76b15")
 * ```
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const nextColour = (taken: ReadonlyArray<string>): string =>
  (accountColours.find((colour) => !taken.includes(colour.value)) ?? accountColours[0]!).value

/**
 * What an account is to the user: their `main` account, a `project`'s, a `company`'s, or a `personal` one.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const AccountRole = Schema.Literals(["main", "project", "company", "personal"])

/**
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type AccountRole = typeof AccountRole.Type

/**
 * An account as the user adds it: its handle, its colour and its role (`main` when left out). What it is for, who it
 * writes for and how it sounds live in its brief, in memory.
 *
 * **Example** (A new account)
 *
 * ```ts import.meta.vitest
 * import { assert } from "@effect/vitest"
 * import * as Schema from "effect/Schema"
 * import { AccountInput } from "./Account.ts"
 *
 * const is = Schema.is(AccountInput)
 * const input = { handle: "envoy1084", colour: "#3b82f6", role: "main" }
 * assert.isTrue(is(input))
 * assert.isFalse(is({ ...input, handle: "@envoy1084" }))
 * ```
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const AccountInput = Schema.Struct({
  handle: Handle,
  colour: AccountColour,
  role: Schema.optionalKey(AccountRole)
}).pipe(Schema.annotate({ identifier: "@envoyos/uikit/examples/domain/accounts/Account/AccountInput" }))

/**
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export type AccountInput = typeof AccountInput.Type

/**
 * Changes to an account: any of its handle, colour and role, the rest kept.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const AccountChanges = Schema.Struct({
  handle: Schema.optionalKey(Handle),
  colour: Schema.optionalKey(AccountColour),
  role: Schema.optionalKey(AccountRole)
}).pipe(Schema.annotate({ identifier: "@envoyos/uikit/examples/domain/accounts/Account/AccountChanges" }))

/**
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export type AccountChanges = typeof AccountChanges.Type

/**
 * An X account a user manages. Another user may add the same X account; each keeps their own. `xUserId` is learned
 * from the first capture that sees it; `verifiedAt` is set when the user's own extension captures while signed in to
 * X as it, which analytics and "my posts" need. An archived account keeps its history but gets no suggestions or
 * reminders.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export class Account extends Schema.Class<Account>("@envoyos/uikit/examples/domain/accounts/Account/Account")({
  id: AccountId,
  userId: UserId,
  xUserId: Schema.NullOr(XUserId),
  handle: Handle,
  colour: AccountColour,
  role: AccountRole,
  verifiedAt: Schema.NullOr(Schema.DateTimeUtc),
  createdAt: Schema.DateTimeUtc,
  archivedAt: Schema.NullOr(Schema.DateTimeUtc)
}) {}

/**
 * An account's own X profile as last captured: its display name, its avatar (X's `pbs.twimg.com` URL) and whether it
 * has X Premium's check.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const AccountXProfile = Schema.Struct({
  name: Schema.String,
  avatarUrl: Schema.NullOr(Schema.String),
  verified: Schema.Boolean
}).pipe(Schema.annotate({ identifier: "@envoyos/uikit/examples/domain/accounts/Account/AccountXProfile" }))

/**
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export type AccountXProfile = typeof AccountXProfile.Type

/**
 * An account's follower count at a moment its profile was captured.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const FollowerCount = Schema.Struct({
  at: Schema.DateTimeUtc,
  followers: Schema.Int
}).pipe(Schema.annotate({ identifier: "@envoyos/uikit/examples/domain/accounts/Account/FollowerCount" }))

/**
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export type FollowerCount = typeof FollowerCount.Type

/**
 * An account at a glance: its followers now and seven days ago (from its own profile as captured), its last capture,
 * and when its analytics were last captured. `profile` is its own X profile as last captured (`null` when nothing of
 * it was), and `followerHistory` its follower counts over the last seven days, oldest first: the latest count at or
 * before seven days ago when there is one, so a line starts at the week's start, then every count after.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export class AccountOverview
  extends Schema.Class<AccountOverview>("@envoyos/uikit/examples/domain/accounts/Account/AccountOverview")({
    account: Account,
    followers: Schema.NullOr(Schema.Int),
    followersWeekAgo: Schema.NullOr(Schema.Int),
    lastCaptureAt: Schema.NullOr(Schema.DateTimeUtc),
    analyticsAt: Schema.NullOr(Schema.DateTimeUtc),
    profile: Schema.NullOr(AccountXProfile).pipe(Schema.withConstructorDefault(Effect.succeed(null))),
    followerHistory: Schema.Array(FollowerCount).pipe(Schema.withConstructorDefault(Effect.succeed([])))
  })
{}
