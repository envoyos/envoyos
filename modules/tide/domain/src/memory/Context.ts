/**
 * The context agents read before they write: one markdown document built from memory, the account's brief, feedback
 * and the last cycle. The server gathers a {@link ContextWorld}; {@link contextOf} writes it, deterministically and
 * within a budget per section, so the text stays stable for a model's prompt cache.
 *
 * @since 0.0.1
 */
import * as DateTime from "effect/DateTime"
import { cadenceLine, type Progress } from "../cadence/Cadence.ts"
import type { AccountId } from "../Ids.ts"
import { estimateTokens } from "../text/Tokens.ts"
import type { BriefField, MemoryData, MemoryEntry } from "./Memory.ts"

/**
 * A cadence brief's target: posts and replies a day, threads a week, long pieces a month.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type CadenceData = Extract<MemoryData, { readonly _tag: "cadence" }>

/**
 * One line of an account's brief.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface BriefLine {
  readonly field: Exclude<BriefField, "goal" | "cadence">
  readonly text: string
}

/**
 * Everything the context says, gathered by the server. `day` is the owner's today (no time of day); lists hold active
 * entries unless named otherwise.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface ContextWorld {
  readonly day: string
  readonly account: { readonly id: AccountId; readonly handle: string } | null
  /** Facts and preferences about the owner. */
  readonly you: ReadonlyArray<MemoryEntry>
  readonly brief: ReadonlyArray<BriefLine>
  readonly goal: { readonly followers: number; readonly by: string; readonly now: number | null } | null
  readonly cadence: { readonly target: CadenceData; readonly progress: Progress } | null
  /** Preferences and lessons: the account's own (`accountId` set) and every account's. */
  readonly rules: ReadonlyArray<MemoryEntry>
  /** Proposed entries, and active ones with a retire proposal. */
  readonly proposed: ReadonlyArray<MemoryEntry>
  readonly examples: {
    readonly rewrites: ReadonlyArray<{ readonly before: string; readonly after: string }>
    readonly posts: ReadonlyArray<{ readonly text: string; readonly why: string }>
  }
  readonly feedback: {
    readonly counts: Readonly<Record<string, number>>
    readonly skips: ReadonlyArray<{
      readonly kind: string
      readonly text: string
      readonly reasons: ReadonlyArray<string>
      readonly note: string | null
    }>
    readonly edits: ReadonlyArray<{ readonly before: string; readonly after: string }>
    readonly notes: ReadonlyArray<string>
  } | null
  readonly people: ReadonlyArray<
    { readonly handle: string; readonly name: string; readonly lines: ReadonlyArray<string> }
  >
  readonly ideas: ReadonlyArray<MemoryEntry>
  readonly lastCycle: { readonly day: string; readonly summary: string } | null
}

/**
 * About how many tokens each section may take: 3,750 in all, so the document stays under 4,000.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const SECTION_BUDGETS = {
  you: 300,
  brief: 400,
  rules: 600,
  proposed: 150,
  examples: 800,
  feedback: 700,
  people: 400,
  ideas: 200,
  lastCycle: 200
} as const

/**
 * A section of the context by name.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type ContextSection = keyof typeof SECTION_BUDGETS

/**
 * The context as written: its text, its estimated tokens, and each section's tokens and how many lines were cut to
 * keep it within budget.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface ContextDocument {
  readonly text: string
  readonly tokens: number
  readonly sections: ReadonlyArray<{ readonly name: ContextSection; readonly tokens: number; readonly cut: number }>
}

const MAX_IDEAS = 10
const MAX_SUMMARY = 700
const FEEDBACK_ORDER = ["skipped", "edited", "noted", "kept", "scheduled", "posted", "expired", "withdrawn", "created"]

const numbers = new Intl.NumberFormat("en-US")

const quoted = (text: string) => JSON.stringify(text)

const byCreation = (a: MemoryEntry, b: MemoryEntry) =>
  DateTime.toEpochMillis(a.createdAt) - DateTime.toEpochMillis(b.createdAt) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)

const daysBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000)

interface Section {
  readonly name: ContextSection
  readonly heading: string
  /** Each unit is cut whole: a line, or a block of lines that belong together. */
  readonly units: ReadonlyArray<string>
  readonly more: string
}

const BRIEF_LABELS = { focus: "Focus", audience: "Audience", voice: "Voice", pillars: "Pillars", avoid: "Avoid" }

const briefUnits = (world: ContextWorld): Array<string> => {
  const units = world.brief.map((line) => `- ${BRIEF_LABELS[line.field]}: ${line.text}`)

  if (world.goal !== null) {
    const { by, followers, now } = world.goal
    const target = `${numbers.format(followers)} followers by ${by}`
    if (now === null) units.push(`- Goal: ${target}, no count captured yet`)
    else {
      const days = daysBetween(world.day, by)
      const left = followers - now
      const pace = left <= 0
        ? "reached"
        : days <= 0
        ? "past its date"
        : `${numbers.format(Math.ceil(left / days))} a day to go`
      units.push(`- Goal: ${numbers.format(now)} of ${target} (${pace})`)
    }
  }

  if (world.cadence !== null) {
    const { progress, target } = world.cadence
    units.push(
      `- Cadence ${cadenceLine(target)}; today ${progress.posts.done} and ${progress.replies.done}` +
        (target.threads === 0 ? "" : `, ${progress.threads.done} of ${target.threads} threads this week`) +
        (target.long === 0 ? "" : `, ${progress.long.done} of ${target.long} long pieces this month`)
    )
  }
  return units
}

const ruleUnits = (world: ContextWorld): Array<string> => {
  const order = (a: MemoryEntry, b: MemoryEntry) => b.seenCount - a.seenCount || byCreation(a, b)
  const line = (entry: MemoryEntry) => `- ${entry.text} (seen ${entry.seenCount}, evidence ${entry.evidence.length})`
  const own = world.rules.filter((entry) => world.account !== null && entry.accountId === world.account.id)
  const every = world.rules.filter((entry) => entry.accountId === null).toSorted(order).map(line)

  const units = own.toSorted(order).map(line)
  if (world.account !== null && every.length > 0) every[0] = `\n### Every account\n${every[0]}`
  return [...units, ...every]
}

const exampleUnits = (world: ContextWorld): Array<string> => {
  const rewrites = world.examples.rewrites.map((rewrite) =>
    `- Before: ${quoted(rewrite.before)}\n  After: ${quoted(rewrite.after)}`
  )
  const posts = world.examples.posts.map((post) => `- ${quoted(post.text)}\n  Why: ${post.why}`)
  if (rewrites.length > 0) rewrites[0] = `### Your rewrites\n${rewrites[0]}`
  if (posts.length > 0) posts[0] = `${rewrites.length > 0 ? "\n" : ""}### Best posts\n${posts[0]}`
  return [...rewrites, ...posts]
}

const feedbackUnits = (world: ContextWorld): Array<string> => {
  if (world.feedback === null) return []
  const { counts, edits, notes, skips } = world.feedback
  const keys = Object.keys(counts).toSorted((a, b) => {
    const rank = (key: string) => FEEDBACK_ORDER.includes(key) ? FEEDBACK_ORDER.indexOf(key) : FEEDBACK_ORDER.length
    return rank(a) - rank(b) || (a < b ? -1 : a > b ? 1 : 0)
  })
  const units = keys.length > 0 ? [`- ${keys.map((key) => `${key} ${counts[key]}`).join(", ")}`] : []

  for (const skip of skips) {
    const reasons = skip.reasons.length > 0 ? `; reasons: ${skip.reasons.join(", ")}` : ""
    const note = skip.note === null ? "" : `; note: ${quoted(skip.note)}`
    units.push(`- Skipped a ${skip.kind}: ${quoted(skip.text)}${reasons}${note}`)
  }
  for (const edit of edits) units.push(`- Edited: ${quoted(edit.before)}\n  To: ${quoted(edit.after)}`)
  for (const note of notes) units.push(`- Noted: ${quoted(note)}`)
  return units
}

const sectionsOf = (world: ContextWorld): Array<Section> => {
  const handle = world.account === null ? null : `@${world.account.handle}`
  const accountArgument = handle === null ? "" : `, account: "${handle}"`

  return [
    {
      name: "you",
      heading: "You",
      units: world.you.toSorted(byCreation).map((entry) => `- ${entry.text}`),
      more: `tide_memory_list { scope: "you" }`
    },
    {
      name: "brief",
      heading: `Brief for ${handle}`,
      units: handle === null ? [] : briefUnits(world),
      more: `tide_memory_list { scope: "account", kind: "brief"${accountArgument} }`
    },
    {
      name: "rules",
      heading: "What works and what to avoid",
      units: ruleUnits(world),
      more: `tide_memory_list { scope: "account"${accountArgument} }`
    },
    {
      name: "proposed",
      heading: "Proposed, don't propose again",
      units: world.proposed.toSorted(byCreation).map((entry) =>
        `- [${entry.status === "proposed" ? entry.kind : "retire?"} ${entry.id}] ${entry.text}`
      ),
      more: `tide_memory_list { status: "proposed" }`
    },
    { name: "examples", heading: "Examples", units: exampleUnits(world), more: `tide_memory_list { kind: "example" }` },
    {
      name: "feedback",
      heading: "Feedback since the last cycle",
      units: feedbackUnits(world),
      more: "tide_suggestions_feedback {}"
    },
    {
      name: "people",
      heading: "People",
      units: world.people.toSorted((a, b) => a.handle < b.handle ? -1 : a.handle > b.handle ? 1 : 0).map((person) =>
        [`### @${person.handle} (${person.name})`, ...person.lines.map((line) => `- ${line}`)].join("\n")
      ).map((unit, index) => index === 0 ? unit : `\n${unit}`),
      more: `tide_memory_list { scope: "person" }`
    },
    {
      name: "ideas",
      heading: "Ideas",
      units: world.ideas.toSorted((a, b) => byCreation(b, a)).slice(0, MAX_IDEAS).map((entry) => `- ${entry.text}`),
      more: `tide_memory_list { kind: "idea" }`
    },
    {
      name: "lastCycle",
      heading: `Last cycle (${world.lastCycle?.day})`,
      units: world.lastCycle === null ? [] : [
        world.lastCycle.summary.length > MAX_SUMMARY
          ? `${world.lastCycle.summary.slice(0, MAX_SUMMARY)}…`
          : world.lastCycle.summary
      ],
      more: "tide_suggestions_list {}"
    }
  ]
}

const write = (heading: string, units: ReadonlyArray<string>) => `## ${heading}\n\n${units.join("\n").trimStart()}`

/**
 * Writes the context: a title and the day, then each section that has something to say, in a fixed order. A section
 * over its budget drops whole lines from its end, then says how many and how to read them (`tide_memory_list`).
 *
 * **Example** (A world with nothing in it)
 *
 * ```ts import.meta.vitest
 * import { assert } from "@effect/vitest"
 * import { contextOf } from "@envoyos/tide-domain/memory/Context"
 *
 * const empty = {
 *   day: "2026-12-11", account: null, you: [], brief: [], goal: null, cadence: null, rules: [], proposed: [],
 *   examples: { rewrites: [], posts: [] }, feedback: null, people: [], ideas: [], lastCycle: null
 * }
 * assert.strictEqual(contextOf(empty).text, "# Context\n\nToday is 2026-12-11.")
 * ```
 *
 * @stability unstable
 * @category rendering
 * @since 0.0.1
 */
export const contextOf = (world: ContextWorld): ContextDocument => {
  const title = world.account === null ? "# Context" : `# Context for @${world.account.handle}`
  const parts = [`${title}\n\nToday is ${world.day}.`]
  const sections: Array<ContextDocument["sections"][number]> = []

  for (const section of sectionsOf(world)) {
    if (section.units.length === 0) continue
    const budget = SECTION_BUDGETS[section.name]

    let kept = section.units.length
    let text = write(section.heading, section.units)
    while (estimateTokens(text) > budget && kept > 0) {
      kept -= 1
      const more = `- … ${section.units.length - kept} more: ${section.more}`
      text = write(section.heading, [...section.units.slice(0, kept), more])
    }

    parts.push(text)
    sections.push({ name: section.name, tokens: estimateTokens(text), cut: section.units.length - kept })
  }

  const text = parts.join("\n\n")
  return { text, tokens: estimateTokens(text), sections }
}
