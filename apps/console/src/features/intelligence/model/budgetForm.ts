/**
 * The budget dialog's values and the rules that turn them into a budget.
 * @stability unstable
 * @since 0.0.1
 */
import { budget } from "@envoyos/protocol/ai/Budgets"
import { providers } from "@envoyos/protocol/ai/Profiles"
import { Schema, SchemaGetter } from "effect"

import { microdollars } from "./spend.ts"

const maximum = 1_000_000_000_000
const dollarPattern = /^(?:[0-9]+(?:\.[0-9]{1,6})?|\.[0-9]{1,6})$/

const dollars = (optional: boolean) =>
  Schema.String.check(Schema.makeFilter((text) => {
    if (optional && text.trim() === "") return true

    return dollarPattern.test(text.trim()) && microdollars(text) <= maximum ||
      "Enter $0 to $1,000,000 with up to six decimals."
  }))

const wholeNumber = Schema.String.check(
  Schema.makeFilter((text) =>
    text.trim() === "" || /^[0-9]+$/.test(text.trim()) && Number(text) <= maximum ||
    "Enter a whole number, or leave it empty for no limit."
  )
)

const percent = Schema.String.check(
  Schema.makeFilter((text) =>
    text.trim() === "" || /^[0-9]+$/.test(text.trim()) && Number(text) >= 1 && Number(text) <= 100 ||
    "Enter a percentage from 1 to 100, or leave it empty."
  )
)

// Select values arrive as strings. Decoding checks they are one of the schema's literals.
const choice = <S extends Schema.Top>(schema: S) =>
  Schema.String.pipe(Schema.decodeTo(schema, {
    decode: SchemaGetter.passthrough({ strict: false }),
    encode: SchemaGetter.passthrough({ strict: false })
  }))

/**
 * What the dialog's inputs hold: text for every field, switches as booleans. An empty scope or limit means none.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const BudgetFormValues = Schema.Struct({
  app: Schema.String,
  agent: Schema.String,
  provider: choice(Schema.Union([Schema.Literal(""), providers])),
  role: Schema.String,
  model: Schema.String,
  period: choice(budget.fields.period),
  limit: dollars(false),
  notifyOnly: Schema.Boolean,
  paused: Schema.Boolean,
  requests: wholeNumber,
  tokens: wholeNumber,
  notifyAt: percent,
  perRequest: dollars(true)
})

/**
 * Decode the dialog's values to the `budget` the API takes, or encode a saved budget back to them. Each issue sits
 * on the field it names, so the form shows it there. `duplicate` reports a new budget whose scope and period
 * already have one; editing passes none, because the scope cannot change.
 *
 * ```ts
 * import { Schema } from "effect"
 * import { budgetForm } from "./features/intelligence/model/budgetForm.ts"
 *
 * const form = budgetForm(() => false)
 * const values = Schema.encodeSync(form)({ period: "month", limit: 10_000_000 })
 * Schema.decodeSync(form)(values) // { period: "month", limit: 10000000, notifyOnly: false, paused: false }
 * ```
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const budgetForm = (duplicate?: (row: typeof budget.Type) => boolean) =>
  BudgetFormValues.pipe(
    Schema.decodeTo(budget, {
      decode: SchemaGetter.transform((values) => ({
        period: values.period,
        limit: microdollars(values.limit),
        notifyOnly: values.notifyOnly,
        paused: values.paused,
        ...values.app !== "" && { app: values.app },
        ...values.agent !== "" && { agent: values.agent },
        ...values.role !== "" && { role: values.role },
        ...values.model !== "" && { model: values.model },
        ...values.provider !== "" && { provider: values.provider },
        ...values.requests.trim() !== "" && { requests: Number(values.requests) },
        ...values.tokens.trim() !== "" && { tokens: Number(values.tokens) },
        ...values.notifyAt.trim() !== "" && { notifyAt: Number(values.notifyAt) },
        ...values.perRequest.trim() !== "" && { perRequest: microdollars(values.perRequest) }
      })),
      encode: SchemaGetter.transform((row) => ({
        app: row.app ?? "",
        agent: row.agent ?? "",
        provider: row.provider ?? "",
        role: row.role ?? "",
        model: row.model ?? "",
        period: row.period,
        limit: String(row.limit / 1_000_000),
        notifyOnly: row.notifyOnly ?? false,
        paused: row.paused ?? false,
        requests: row.requests === undefined ? "" : String(row.requests),
        tokens: row.tokens === undefined ? "" : String(row.tokens),
        notifyAt: row.notifyAt === undefined ? "" : String(row.notifyAt),
        perRequest: row.perRequest === undefined ? "" : String(row.perRequest / 1_000_000)
      }))
    })
  ).check(Schema.makeFilter((row) =>
    !duplicate?.(row) ||
    { path: ["period"], issue: "A budget already exists for this scope and period. Edit it from the table." }
  ))
