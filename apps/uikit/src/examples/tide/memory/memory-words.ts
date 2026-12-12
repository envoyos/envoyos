import { format } from "date-fns"
import * as DateTime from "effect/DateTime"
import type { CycleId } from "../../domain/Ids.ts"
import type { MemoryData, MemoryEntry, MemoryField, MemoryKind } from "../../domain/memory/Memory.ts"
import type { Origin } from "../../domain/Origin.ts"

const COUNT = new Intl.NumberFormat("en")
// A goal's date is a day, kept at midnight UTC: read in UTC so no time zone moves it a day.
const GOAL_DAY = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })
const NO_CYCLES: ReadonlySet<CycleId> = new Set()

const plural = (count: number, one: string, many: string) => count === 1 ? one : `${count} ${many}`

/** A list as said: "Effect", "Effect and design", "Effect, TypeScript and design". */
const listWords = (values: ReadonlyArray<string>): string =>
  values.length <= 1 ? values.join("") : `${values.slice(0, -1).join(", ")} and ${values.at(-1)}`

const dayOf = (at: DateTime.Utc) => format(DateTime.toDateUtc(at), "d MMM")

/**
 * Where an entry came from, in a few words:
 * - tide itself: "Imported" (an import, `reason: "import"`), else "From tide";
 * - a cycle listed in `weeklyCycles`: "From the Sunday review";
 * - the owner writing it: "You";
 * - the owner's words in a chat: "From Ask, 11 Dec" through Ask, else "From a chat, 11 Dec";
 * - a skip, an edit or a note, counted by the signals behind it: "From a skip", "From 3 skips";
 * - an outcome: "From how your posts did";
 * - the agent's own reading: "From Ask, 11 Dec", "From tide's models" or "From your agent", by who wrote it.
 *
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export const sourceWords = (
  entry: Pick<MemoryEntry, "source" | "author" | "seenCount" | "createdAt">,
  weeklyCycles: ReadonlySet<CycleId> = NO_CYCLES
): string => {
  const { author } = entry
  if (author.kind === "server") return author.reason === "import" ? "Imported" : "From tide"
  if (author.kind === "cycle" && author.cycleId !== undefined && weeklyCycles.has(author.cycleId)) {
    return "From the Sunday review"
  }

  const signals = Math.max(1, entry.seenCount)
  switch (entry.source) {
    case "owner":
      return "You"
    case "chat":
      return author.kind === "ask" ? `From Ask, ${dayOf(entry.createdAt)}` : `From a chat, ${dayOf(entry.createdAt)}`
    case "skip":
      return `From ${plural(signals, "a skip", "skips")}`
    case "edit":
      return `From ${plural(signals, "an edit", "edits")}`
    case "note":
      return `From ${plural(signals, "a note", "notes")}`
    case "outcome":
      return "From how your posts did"
    case "agent":
      return author.kind === "ask" ?
        `From Ask, ${dayOf(entry.createdAt)}` :
        author.kind === "model" ?
        "From tide's models" :
        "From your agent"
  }
}

/**
 * Who made a change, as the end of a sentence: "by you", "by your agent", "by Ask", "by tide's models", "by tide".
 *
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export const authorWords = (origin: Origin): string => {
  switch (origin.kind) {
    case "owner":
      return "by you"
    case "cycle":
      return "by your agent"
    case "ask":
      return "by Ask"
    case "model":
      return "by tide's models"
    case "server":
      return "by tide"
  }
}

const KINDS: Readonly<Record<MemoryKind, string>> = {
  brief: "Brief",
  fact: "Fact",
  preference: "Preference",
  lesson: "Lesson",
  example: "Example",
  idea: "Idea"
}

const FIELDS: Readonly<Record<MemoryField, string>> = {
  focus: "Focus",
  audience: "Audience",
  voice: "Voice",
  pillars: "Pillars",
  avoid: "Avoid",
  goal: "Goal",
  cadence: "Cadence",
  relationship: "Relationship",
  circle: "Circle",
  reply: "Reply rule"
}

/**
 * What an entry is, as its quiet label: the field it fills ("Goal", "Circle"), else its kind ("Lesson").
 *
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export const kindWords = (entry: Pick<MemoryEntry, "kind" | "field">): string =>
  entry.field === null ? KINDS[entry.kind] : FIELDS[entry.field]

/** A person's reply rule as its badge says it; "always" needs no badge. */
export const replyWords = (rule: "never" | "careful" | "always"): string | null =>
  rule === "never" ? "Never reply" : rule === "careful" ? "Careful" : null

/**
 * A field's typed data in words: pillars and what to avoid as a list ("Effect, TypeScript and design"), the goal as
 * "5,000 followers by 30 June 2027", the cadence as "2 posts, 5 replies and 1 thread a day", a circle by its name and
 * the reply rule as its badge. `null` when the field has no data, or data of another field.
 *
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export const fieldWords = (field: MemoryField, data: MemoryData | null): string | null => {
  if (data === null || data._tag !== field) return null
  switch (data._tag) {
    case "pillars":
    case "avoid":
      return listWords(data.values)
    case "goal":
      return `${COUNT.format(data.followers)} followers by ${GOAL_DAY.format(DateTime.toDateUtc(data.by))}`
    case "cadence": {
      const daily = [
        data.posts === 0 ? null : plural(data.posts, "1 post", "posts"),
        data.replies === 0 ? null : plural(data.replies, "1 reply", "replies")
      ].filter((part) => part !== null)
      const parts = [
        daily.length === 0 ? null : `${listWords(daily)} a day`,
        data.threads === 0 ? null : `${plural(data.threads, "1 thread", "threads")} a week`,
        data.long === 0 ? null : `${plural(data.long, "1 long piece", "long pieces")} a month`
      ].filter((part) => part !== null)
      return parts.length === 0 ? "Nothing planned" : parts.join(", ")
    }
    case "circle":
      return data.name
    case "reply":
      return replyWords(data.rule) ?? "Always reply"
  }
}
