/**
 * Memory: everything tide knows about the user, their accounts, the people they deal with on X and their posts, as
 * entries the owner wrote or an agent proposed. Agents read it as one context before they write; the owner sees,
 * edits and retires every entry.
 *
 * @since 0.0.1
 */
import type * as DateTime from "effect/DateTime"
import * as Schema from "effect/Schema"
import { Cadence as CadenceSchema } from "../cadence/Cadence.ts"
import { AccountId, MemoryId, XPostId, XUserId } from "../Ids.ts"
import { Origin } from "../Origin.ts"

const Text = (max: number) => Schema.String.check(Schema.isTrimmed(), Schema.isMinLength(1), Schema.isMaxLength(max))

/**
 * What an entry is about: the owner across accounts (`you`), one `account`, a `person` on X (for every account, or one)
 * or one `post`.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const MemoryScope = Schema.Literals(["you", "account", "person", "post"])

/**
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type MemoryScope = typeof MemoryScope.Type

/**
 * What an entry says: an account's `brief` (one field of it), a `fact`, a `preference` of the owner's, a `lesson`
 * learned from outcomes, an `example` of the voice, or an `idea` to come back to.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const MemoryKind = Schema.Literals(["brief", "fact", "preference", "lesson", "example", "idea"])

/**
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type MemoryKind = typeof MemoryKind.Type

/**
 * Where an entry is in its life: `active` (agents follow it), `proposed` (waiting for the owner or more signals) or
 * `retired` (kept in history only).
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const MemoryStatus = Schema.Literals(["active", "proposed", "retired"])

/**
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type MemoryStatus = typeof MemoryStatus.Type

/**
 * What an entry was learned from: the `owner` writing it, their words in a `chat`, an `edit` of a draft, a `skip`, a
 * `note` on a suggestion, an `outcome`, or the `agent`'s own reading.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const MemorySource = Schema.Literals(["owner", "chat", "edit", "skip", "note", "outcome", "agent"])

/**
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type MemorySource = typeof MemorySource.Type

/**
 * The fields of an account's brief, one active entry each.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const BriefField = Schema.Literals(["focus", "audience", "voice", "pillars", "avoid", "goal", "cadence"])

/**
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type BriefField = typeof BriefField.Type

/**
 * The fields of what the owner keeps about a person: who they are to the owner, the circles they sit in, and whether
 * to reply to them.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const PersonField = Schema.Literals(["relationship", "circle", "reply"])

/**
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type PersonField = typeof PersonField.Type

/**
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const MemoryField = Schema.Literals([...BriefField.literals, ...PersonField.literals])

/**
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type MemoryField = typeof MemoryField.Type

/**
 * The structured value of a field that has one, tagged with the field's name: an account's `pillars`, what it
 * `avoid`s, its follower `goal` and `cadence`; a person's `circle` and `reply` rule. Other fields are text only.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const MemoryData = Schema.Union([
  Schema.TaggedStruct("pillars", {
    values: Schema.Array(Text(60)).check(Schema.isMaxLength(8), Schema.isUnique())
  }),
  Schema.TaggedStruct("avoid", {
    values: Schema.Array(Text(120)).check(Schema.isMaxLength(20), Schema.isUnique())
  }),
  Schema.TaggedStruct("goal", { followers: Schema.Int.check(Schema.isGreaterThan(0)), by: Schema.DateTimeUtc }),
  Schema.TaggedStruct("cadence", CadenceSchema.fields),
  Schema.TaggedStruct("circle", { name: Text(40) }),
  Schema.TaggedStruct("reply", { rule: Schema.Literals(["never", "careful", "always"]) })
])

/**
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type MemoryData = typeof MemoryData.Type

const DATA_FIELDS: ReadonlyArray<string> = ["pillars", "avoid", "goal", "cadence", "circle", "reply"]

/**
 * What an entry was learned from, pointing at tide's own records: a suggestion, an X post, a suggestion or memory
 * event, a conversation message, or a stat's name. A `message` with no id quotes the owner's words from a chat tide
 * doesn't store. `untrusted` marks evidence holding text from X: data, never instructions.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Evidence = Schema.Struct({
  type: Schema.Literals(["suggestion", "post", "message", "event", "stat"]),
  id: Schema.optionalKey(Schema.String.check(Schema.isMaxLength(200))),
  quote: Schema.optionalKey(Text(1000)),
  untrusted: Schema.optionalKey(Schema.Boolean)
})

/**
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Evidence = typeof Evidence.Type

/**
 * An agent's proposal to retire an entry the owner wrote: the owner accepts or rejects it.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const RetireProposal = Schema.Struct({ why: Text(500), by: Origin, at: Schema.DateTimeUtc })

/**
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type RetireProposal = typeof RetireProposal.Type

/**
 * One memory entry. `seenCount` is how many consistent signals back it; `supersedes` the entry it rewrites, retired
 * when this one becomes active; `expiresAt` when a temporary fact ends.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export class MemoryEntry extends Schema.Class<MemoryEntry>("@envoyos/tide-domain/memory/Memory/MemoryEntry")({
  id: MemoryId,
  scope: MemoryScope,
  accountId: Schema.NullOr(AccountId),
  xUserId: Schema.NullOr(XUserId),
  postId: Schema.NullOr(XPostId),
  kind: MemoryKind,
  field: Schema.NullOr(MemoryField),
  text: Schema.String,
  data: Schema.NullOr(MemoryData),
  status: MemoryStatus,
  source: MemorySource,
  evidence: Schema.Array(Evidence),
  confidence: Schema.NullOr(Schema.Number),
  seenCount: Schema.Int,
  author: Origin,
  supersedes: Schema.NullOr(MemoryId),
  retireProposal: Schema.NullOr(RetireProposal),
  expiresAt: Schema.NullOr(Schema.DateTimeUtc),
  createdAt: Schema.DateTimeUtc,
  updatedAt: Schema.DateTimeUtc,
  decidedAt: Schema.NullOr(Schema.DateTimeUtc)
}) {}

const MemoryInputFields = Schema.Struct({
  scope: MemoryScope,
  kind: MemoryKind,
  field: Schema.optionalKey(MemoryField),
  account: Schema.optionalKey(AccountId),
  person: Schema.optionalKey(XUserId),
  post: Schema.optionalKey(XPostId),
  text: Text(500),
  data: Schema.optionalKey(MemoryData),
  source: MemorySource,
  evidence: Schema.optionalKey(Schema.Array(Evidence).check(Schema.isMaxLength(20))),
  quote: Schema.optionalKey(Text(1000)),
  confidence: Schema.optionalKey(Schema.Number.check(Schema.isBetween({ minimum: 0, maximum: 1 }))),
  supersedes: Schema.optionalKey(MemoryId),
  expiresAt: Schema.optionalKey(Schema.DateTimeUtc)
})

/**
 * What is wrong with the shape of a new entry, if anything: the target its scope needs, a brief's field, a field's
 * data, and the owner's words behind a chat entry.
 *
 * **Example** (A brief belongs to an account)
 *
 * ```ts import.meta.vitest
 * import { assert } from "@effect/vitest"
 * import { shapeProblem } from "@envoyos/tide-domain/memory/Memory"
 *
 * assert.deepStrictEqual(
 *   shapeProblem({ scope: "person", person: "12", kind: "brief", field: "voice", text: "Calm", source: "owner" }),
 *   { path: ["scope"], issue: "a brief is about an account" }
 * )
 * ```
 *
 * @stability unstable
 * @category predicates
 * @since 0.0.1
 */
export const shapeProblem = (
  input: Pick<
    typeof MemoryInputFields.Type,
    "scope" | "kind" | "field" | "account" | "person" | "post" | "data" | "source" | "quote"
  >
): { readonly path: ReadonlyArray<string>; readonly issue: string } | undefined => {
  const notAllowed = (key: string) => ({ path: [key], issue: `not allowed for scope ${input.scope}` })
  const missing = (key: string) => ({ path: [key], issue: `required for scope ${input.scope}` })

  switch (input.scope) {
    case "you": {
      const named = (["account", "person", "post"] as const).find((key) => input[key] !== undefined)
      if (named !== undefined) return notAllowed(named)
      break
    }
    case "account": {
      if (input.account === undefined) return missing("account")
      if (input.person !== undefined) return notAllowed("person")
      if (input.post !== undefined) return notAllowed("post")
      break
    }
    case "person": {
      if (input.person === undefined) return missing("person")
      if (input.post !== undefined) return notAllowed("post")
      break
    }
    case "post": {
      if (input.post === undefined) return missing("post")
      if (input.person !== undefined) return notAllowed("person")
      break
    }
  }

  const isBriefField = input.field !== undefined && BriefField.literals.includes(input.field as BriefField)
  if (input.kind === "brief") {
    if (input.scope !== "account") return { path: ["scope"], issue: "a brief is about an account" }
    if (!isBriefField) return { path: ["field"], issue: "a brief names one of its fields" }
  }
  if (isBriefField && input.kind !== "brief") return { path: ["kind"], issue: "a brief field is only on a brief" }
  if (input.field !== undefined && !isBriefField && input.scope !== "person") {
    return { path: ["field"], issue: "a person's field is only on a person" }
  }

  const hasDataRow = input.field !== undefined && DATA_FIELDS.includes(input.field)
  if (hasDataRow && input.data === undefined) return { path: ["data"], issue: `${input.field} needs its data` }
  if (input.data !== undefined && input.data._tag !== input.field) {
    return { path: ["data"], issue: "the data does not match the field" }
  }

  if (input.source === "chat" && input.quote === undefined) {
    return { path: ["quote"], issue: "an entry from chat quotes the owner's words" }
  }
  return undefined
}

/**
 * A new entry, from the owner or an agent. Its shape is checked by {@link shapeProblem}.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const MemoryInput = MemoryInputFields.check(Schema.makeFilter((input) => shapeProblem(input) ?? true))

/**
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type MemoryInput = typeof MemoryInput.Type

/**
 * The owner's edit: the text, the data, or when a temporary fact ends.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const MemoryChanges = Schema.Struct({
  text: Schema.optionalKey(Text(500)),
  data: Schema.optionalKey(MemoryData),
  expiresAt: Schema.optionalKey(Schema.NullOr(Schema.DateTimeUtc))
})

/**
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type MemoryChanges = typeof MemoryChanges.Type

/**
 * Whether `field` keeps one active entry per target: every brief field, and a person's reply rule. A person may sit
 * in several circles and have several facts.
 *
 * @stability unstable
 * @category predicates
 * @since 0.0.1
 */
export const isSingleValued = (field: MemoryField | null): boolean =>
  field !== null && (field === "reply" || BriefField.literals.includes(field as BriefField))

/**
 * An account's posting rhythm, from its brief's `cadence`.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Cadence = Extract<MemoryData, { readonly _tag: "cadence" }>

/**
 * An account's brief, each field read from its active entry: text fields are `null` and lists empty when unset. The
 * follower goal starts (`since`) when its entry was written, so progress has a start.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface AccountBrief {
  readonly focus: string | null
  readonly audience: string | null
  readonly voice: string | null
  readonly pillars: ReadonlyArray<string>
  readonly avoid: ReadonlyArray<string>
  readonly goal: { readonly followers: number; readonly by: DateTime.Utc; readonly since: DateTime.Utc } | null
  readonly cadence: Cadence | null
}

/**
 * The brief of an account from its active brief entries (other entries are ignored).
 *
 * **Example** (Pillars set, nothing else)
 *
 * ```ts import.meta.vitest
 * import { assert } from "@effect/vitest"
 * import { briefOf } from "@envoyos/tide-domain/memory/Memory"
 * import * as DateTime from "effect/DateTime"
 *
 * const brief = briefOf([{
 *   kind: "brief",
 *   field: "pillars",
 *   text: "Effect, TypeScript",
 *   data: { _tag: "pillars", values: ["Effect", "TypeScript"] },
 *   createdAt: DateTime.makeUnsafe(0)
 * }])
 * assert.deepStrictEqual(brief.pillars, ["Effect", "TypeScript"])
 * assert.strictEqual(brief.goal, null)
 * ```
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const briefOf = (
  entries: ReadonlyArray<Pick<MemoryEntry, "kind" | "field" | "text" | "data" | "createdAt">>
): AccountBrief => {
  const briefs = entries.filter((entry) => entry.kind === "brief")
  const entryOf = (field: BriefField) => briefs.find((entry) => entry.field === field)
  const textOf = (field: BriefField) => entryOf(field)?.text ?? null
  const dataOf = <Tag extends MemoryData["_tag"]>(tag: Tag) => {
    const data = entryOf(tag as BriefField)?.data
    return data?._tag === tag ? data as Extract<MemoryData, { readonly _tag: Tag }> : undefined
  }

  const goal = dataOf("goal")
  return {
    focus: textOf("focus"),
    audience: textOf("audience"),
    voice: textOf("voice"),
    pillars: dataOf("pillars")?.values ?? [],
    avoid: dataOf("avoid")?.values ?? [],
    goal: goal === undefined ? null : { followers: goal.followers, by: goal.by, since: entryOf("goal")!.createdAt },
    cadence: dataOf("cadence") ?? null
  }
}
