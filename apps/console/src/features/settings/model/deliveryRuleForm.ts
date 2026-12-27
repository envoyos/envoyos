/**
 * The delivery rule dialog's values and the rules that turn them into a notification preference.
 * @stability unstable
 * @since 0.0.1
 */
import { ChannelKind, Preference, Rule } from "@envoyos/protocol/Notifications"
import { Key } from "@envoyos/sdk/Identifiers"
import { clockValue, parseClockValue } from "@envoyos/ui/format"
import { Option, Schema, SchemaGetter } from "effect"

/**
 * A saved preference: one routing scope and its rule.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Preference = typeof Preference.Type

const valid = <S extends Schema.Decoder<unknown>>(schema: S) => (value: unknown) =>
  Option.isSome(Schema.decodeUnknownOption(schema)(value))

const clock = Schema.String.check(Schema.makeFilter((text) => parseClockValue(text) !== undefined || "Choose a time."))

// The clock filter has already accepted the value.
const minutes = (text: string) => parseClockValue(text) ?? 0

const timezone = Schema.String.check(
  Schema.makeFilter((text) => valid(Rule.fields.timezone)(text.trim()) || "Enter a time zone such as America/New_York.")
)

const category = Schema.String.check(
  Schema.makeFilter((text) =>
    text.trim() === "" || valid(Key)(text.trim()) || "Enter a category key or leave it blank for all categories."
  )
)

const limit = Schema.String.check(
  Schema.makeFilter((text) =>
    text.trim() === "" || /^[0-9]+$/.test(text.trim()) && Number(text) >= 1 && Number(text) <= 10000 ||
    "Enter a limit between 1 and 10,000."
  )
)

/**
 * What the dialog's inputs hold. Times are `HH:MM`, `weekday` is `daily` or `0` (Sunday) to `6`, and an empty
 * category or limit means all categories or no limit.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const DeliveryRuleValues = Schema.Struct({
  app: Schema.String,
  category,
  channels: Schema.Array(ChannelKind),
  timezone,
  quiet: Schema.Boolean,
  start: clock,
  end: clock,
  digest: Schema.Boolean,
  weekday: Schema.Literals(["daily", "0", "1", "2", "3", "4", "5", "6"]),
  at: clock,
  urgent: Schema.Boolean,
  limit
}).check(
  Schema.makeFilter((values) =>
    !values.quiet || values.start !== values.end || { path: ["end"], issue: "Choose different start and end times." }
  )
)

/**
 * The dialog's values for a saved preference, or for a new rule when there is none. `quiet` turns quiet hours on,
 * for the quiet hours dialog.
 *
 * ```ts
 * import { deliveryRuleValues } from "./features/settings/model/deliveryRuleForm.ts"
 *
 * deliveryRuleValues(undefined, true, "UTC").start // "22:00"
 * ```
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export function deliveryRuleValues(
  initial: Preference | undefined,
  quiet: boolean,
  zone: string
): typeof DeliveryRuleValues.Type {
  const policy = initial?.rule ?? undefined

  return {
    app: initial?.app ?? "*",
    category: initial && initial.category !== "*" ? initial.category : "",
    channels: policy?.channels ?? [],
    timezone: policy?.timezone ?? zone,
    quiet: quiet || !!policy?.quiet,
    start: clockValue(policy?.quiet?.start ?? 1320),
    end: clockValue(policy?.quiet?.end ?? 480),
    digest: !!policy?.digest,
    weekday: policy?.digest?.weekday === undefined ? "daily" : weekdayValue(policy.digest.weekday),
    at: clockValue(policy?.digest?.minute ?? 540),
    urgent: policy?.urgentBypass ?? false,
    limit: policy?.dailyLimit === undefined ? "" : String(policy.dailyLimit)
  }
}

/**
 * The starting values of a new rule. The most specific rule decides alone, so a new one starts with the quiet hours of
 * the default rule and the owner's nights stay quiet.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export function newRuleValues(defaults: Preference | undefined, zone: string): typeof DeliveryRuleValues.Type {
  const blank = deliveryRuleValues(undefined, false, zone)
  if (!defaults?.rule) return blank

  const { quiet, start, end, timezone, urgent } = deliveryRuleValues(defaults, false, zone)

  return { ...blank, quiet, start, end, timezone, urgent }
}

function weekdayValue(day: number): typeof DeliveryRuleValues.Type["weekday"] {
  return Schema.decodeUnknownSync(DeliveryRuleValues.fields.weekday)(String(day))
}

/**
 * Decode the dialog's values to the preference the API saves. Each issue sits on the field it names. `existing`
 * holds the saved scopes a new rule must not repeat; editing passes none, because the scope cannot change.
 *
 * ```ts
 * import { Schema } from "effect"
 * import { deliveryRuleForm, deliveryRuleValues } from "./features/settings/model/deliveryRuleForm.ts"
 *
 * Schema.decodeSync(deliveryRuleForm())(deliveryRuleValues(undefined, false, "UTC"))
 * // { app: "*", category: "*", rule: { channels: [], timezone: "UTC", urgentBypass: false } }
 * ```
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const deliveryRuleForm = (existing?: ReadonlyArray<Pick<Preference, "app" | "category">>) =>
  DeliveryRuleValues.pipe(
    Schema.decodeTo(Preference, {
      decode: SchemaGetter.transform((values) => ({
        app: values.app,
        category: values.category.trim() || "*",
        rule: {
          channels: values.channels,
          timezone: values.timezone.trim(),
          urgentBypass: values.urgent,
          ...values.quiet && { quiet: { start: minutes(values.start), end: minutes(values.end) } },
          ...values.digest && {
            digest: {
              minute: minutes(values.at),
              ...values.weekday !== "daily" && { weekday: Number(values.weekday) }
            }
          },
          ...values.limit.trim() !== "" && { dailyLimit: Number(values.limit) }
        }
      })),
      encode: SchemaGetter.transform((saved) => deliveryRuleValues(saved, false, saved.rule?.timezone ?? "UTC"))
    })
  ).check(
    Schema.makeFilter((saved) =>
      !existing?.some((item) => item.app === saved.app && item.category === saved.category) ||
      { path: ["category"], issue: "This rule already exists. Edit it from the list." }
    )
  )
