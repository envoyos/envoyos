/**
 * The facts of an account's morning brief, computed by tide from what it captured: what was read, what grew fast among
 * what X showed, people to look at, the account's own results, trends, suggestions waiting and the day's plan, with the
 * summary of the agent's last finished cycle.
 *
 * @since 0.0.1
 */
import * as Effect from "effect/Effect"
import * as Schema from "effect/Schema"
import { AccountId, CycleId, SuggestionId, XPostId, XUserId } from "../Ids.ts"

/**
 * A section's kind, in the order the brief shows them.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const BriefSectionKind = Schema.Literals(["read", "missed", "people", "results", "trends", "waiting", "plan"])

/**
 * A section: its kind, a title, and its items, each a line of text that may point at a post, a person or a suggestion.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const BriefSection = Schema.Struct({
  kind: BriefSectionKind,
  title: Schema.String.check(Schema.isMinLength(1), Schema.isMaxLength(200)),
  items: Schema.Array(Schema.Struct({
    text: Schema.String.check(Schema.isMinLength(1), Schema.isMaxLength(2000)),
    postId: Schema.optionalKey(XPostId),
    xUserId: Schema.optionalKey(XUserId),
    suggestionId: Schema.optionalKey(SuggestionId)
  })).check(Schema.isMaxLength(50))
})

/**
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type BriefSection = typeof BriefSection.Type

/**
 * A day as `YYYY-MM-DD`, in the user's time zone.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Day = Schema.String.check(Schema.isPattern(/^\d{4}-\d{2}-\d{2}$/))

/**
 * An account's day: the sections with something to say (empty ones are left out), and the agent's last finished cycle
 * with its summary, if any.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export class BriefFacts extends Schema.Class<BriefFacts>("@envoyos/uikit/examples/domain/brief/Brief/BriefFacts")({
  accountId: AccountId,
  day: Day,
  sections: Schema.Array(BriefSection),
  lastCycle: Schema.NullOr(Schema.Struct({ id: CycleId, finishedAt: Schema.DateTimeUtc, summary: Schema.String })),
  /** The newest weekly review of the last 7 days: Home shows it on the brief card. */
  weekly: Schema.NullOr(Schema.Struct({ id: CycleId, finishedAt: Schema.DateTimeUtc, summary: Schema.String })).pipe(
    Schema.withDecodingDefaultKey(Effect.succeed(null)),
    Schema.withConstructorDefault(Effect.succeed(null))
  ),
  /** The day's brief in a few plain lines, written once a day by the server's model; `null` until it is. */
  text: Schema.NullOr(Schema.String).pipe(
    Schema.withDecodingDefaultKey(Effect.succeed(null)),
    Schema.withConstructorDefault(Effect.succeed(null))
  )
}) {}
