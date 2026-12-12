/**
 * Experiments: one account's question answered by its own posts, one tag value (or time of day) against another,
 * run through the suggestions the cycle writes, and finished with a verdict by the weekly review.
 *
 * @since 0.0.1
 */
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Schema from "effect/Schema"
import { AccountId, ExperimentId, MemoryId } from "../Ids.ts"
import { MemoryInput } from "../memory/Memory.ts"

const Text = (max: number) => Schema.String.check(Schema.isTrimmed(), Schema.isMinLength(1), Schema.isMaxLength(max))

/**
 * What an experiment varies: a tag (`hook`, `format`, `length`) or the time of day a post goes out.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Variable = Schema.Literals(["hook", "format", "length", "time"])

/**
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Variable = typeof Variable.Type

/**
 * The times of day a `time` experiment's arms name, on the owner's clock: [from, to) hours.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const TIME_ARMS = { morning: [5, 12], afternoon: [12, 17], evening: [17, 23] } as const

/**
 * One arm: its name, and the tag value (or time of day) its posts carry.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Arm = Schema.Struct({ name: Text(40), value: Text(60) })

/**
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Arm = typeof Arm.Type

/**
 * Where an experiment is.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const ExperimentStatus = Schema.Literals(["running", "done", "abandoned"])

/**
 * An experiment's arms: two or three, each named once.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Arms = Schema.Array(Arm).check(
  Schema.isMinLength(2),
  Schema.isMaxLength(3),
  Schema.makeFilter((arms) =>
    new Set(arms.map((arm) => arm.name.toLowerCase())).size === arms.length || "each arm needs its own name"
  )
)

/**
 * An experiment.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export class Experiment extends Schema.Class<Experiment>("@envoyos/tide-domain/experiments/Experiment/Experiment")({
  id: ExperimentId,
  accountId: AccountId,
  question: Schema.String,
  variable: Variable,
  arms: Arms,
  minPerArm: Schema.Int,
  status: ExperimentStatus,
  startedAt: Schema.DateTimeUtc,
  endsAt: Schema.DateTimeUtc,
  finishedAt: Schema.NullOr(Schema.DateTimeUtc),
  verdict: Schema.NullOr(Schema.String),
  lessonId: Schema.NullOr(MemoryId)
}) {}

/**
 * What starts an experiment: the account, the question, the variable and its arms, how many posts each arm needs
 * (5 by default) and how many days it runs at most (21 by default).
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const ExperimentInput = Schema.Struct({
  account: AccountId,
  question: Text(280),
  variable: Variable,
  arms: Arms,
  minPerArm: Schema.optionalKey(Schema.Int.check(Schema.isBetween({ minimum: 3, maximum: 30 }))),
  days: Schema.optionalKey(Schema.Int.check(Schema.isBetween({ minimum: 7, maximum: 60 })))
}).check(
  Schema.makeFilter((input) =>
    input.variable !== "time" ||
    input.arms.every((arm) => Object.hasOwn(TIME_ARMS, arm.value)) ||
    { path: ["arms"], issue: "a time arm's value is morning, afternoon or evening" }
  )
)

/**
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type ExperimentInput = typeof ExperimentInput.Type

/**
 * What finishes an experiment: the verdict in the agent's words, and a lesson to remember, if any.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const ExperimentFinish = Schema.Struct({
  verdict: Text(1000),
  lesson: Schema.optionalKey(MemoryInput)
})

/**
 * How each arm stands: posts made and still open for it, the median relative impressions and engagement of those posted,
 * and the interval of its difference from the first arm (`null` for the first, and with too few posts).
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export class ExperimentState extends Schema.Class<ExperimentState>(
  "@envoyos/tide-domain/experiments/Experiment/ExperimentState"
)({
  arms: Schema.Array(Schema.Struct({
    name: Schema.String,
    posts: Schema.Int,
    open: Schema.Int,
    medianRelativeImpressions: Schema.NullOr(Schema.Number),
    medianRelativeEngagement: Schema.NullOr(Schema.Number),
    interval: Schema.NullOr(Schema.Struct({ diff: Schema.Number, low: Schema.Number, high: Schema.Number }))
  })),
  due: Schema.Boolean.pipe(Schema.withConstructorDefault(Effect.succeed(false)))
}) {}

/**
 * Whether the weekly review should finish it: every arm has `minPerArm` posts, or its time is up.
 *
 * @stability unstable
 * @category predicates
 * @since 0.0.1
 */
export const isDue = (
  experiment: { readonly minPerArm: number; readonly endsAt: DateTime.Utc },
  posted: ReadonlyArray<number>,
  now: DateTime.Utc
): boolean =>
  DateTime.isGreaterThanOrEqualTo(now, experiment.endsAt) ||
  (posted.length > 0 && posted.every((n) => n >= experiment.minPerArm))
