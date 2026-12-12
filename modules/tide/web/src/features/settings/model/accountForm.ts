// An account as Settings edits it: its identity and its brief, how each is checked, and what saving sends.
import { type Account, type AccountChanges, AccountRole } from "@envoyos/tide-domain/accounts/Account"
import { Cadence, cadenceLine } from "@envoyos/tide-domain/cadence/Cadence"
import type { AccountId } from "@envoyos/tide-domain/Ids"
import type { AccountBrief, BriefField, MemoryData, MemoryInput } from "@envoyos/tide-domain/memory/Memory"
import * as DateTime from "effect/DateTime"
import * as Option from "effect/Option"
import * as Schema from "effect/Schema"

/** Each role, with its label, in the order the form offers them. */
export const ROLES: ReadonlyArray<readonly [AccountRole, string]> = [
  ["main", "Main"],
  ["project", "Project"],
  ["company", "Company"],
  ["personal", "Personal"]
]

export interface AccountFormValues {
  readonly colour: string
  readonly role: AccountRole
}

/** What the form checks as it is typed in. */
export const AccountForm = Schema.Struct({ colour: Schema.String, role: AccountRole })

/** The form's values for `account`. */
export const formOf = (account: Account): AccountFormValues => ({ colour: account.colour, role: account.role })

/** What changed between `account` and the form's `values`; unchanged fields are left out. */
export const changesOf = (account: Account, values: AccountFormValues): AccountChanges => ({
  ...(values.colour === account.colour ? {} : { colour: values.colour }),
  ...(values.role === account.role ? {} : { role: values.role })
})

/** A handle as typed, without the `@` or spaces people paste with it. */
export const handleOf = (typed: string): string => typed.trim().replace(/^@/, "")

/** The brief as the form holds it: texts as typed, lists typed with commas, the goal's day as `2027-06-30`. */
export interface BriefValues {
  readonly focus: string
  readonly audience: string
  readonly voice: string
  readonly pillars: string
  readonly avoid: string
  readonly goal: { readonly followers: string; readonly by: string }
  readonly cadence: {
    readonly posts: string
    readonly replies: string
    readonly threads: string
    readonly long: string
  }
}

/** What saving the brief does: write these entries (one per changed field), or refuse with why. */
export type BriefWrites =
  | { readonly _tag: "Writes"; readonly writes: ReadonlyArray<MemoryInput> }
  | { readonly _tag: "Refused"; readonly field: BriefField; readonly problem: string }

/** The form's values for an account's brief: empty where nothing is set. */
export const briefValuesOf = (brief: AccountBrief): BriefValues => ({
  focus: brief.focus ?? "",
  audience: brief.audience ?? "",
  voice: brief.voice ?? "",
  pillars: brief.pillars.join(", "),
  avoid: brief.avoid.join(", "),
  goal: brief.goal === null ?
    { followers: "", by: "" } :
    { followers: String(brief.goal.followers), by: DateTime.formatIsoDateUtc(brief.goal.by) },
  cadence: brief.cadence === null ?
    { posts: "", replies: "", threads: "", long: "" } :
    {
      posts: String(brief.cadence.posts),
      replies: String(brief.cadence.replies),
      threads: String(brief.cadence.threads),
      long: String(brief.cadence.long)
    }
})

/** A list typed with commas: each item trimmed, empty ones and repeats left out. */
export const listOf = (typed: string): ReadonlyArray<string> => [
  ...new Set(typed.split(",").map((item) => item.trim()).filter((item) => item !== ""))
]

const sameList = (a: ReadonlyArray<string>, b: ReadonlyArray<string>) =>
  a.length === b.length && a.every((item, index) => item === b[index])

const count = (typed: string): number | null => {
  const trimmed = typed.trim()
  if (trimmed === "") return 0
  return /^\d+$/.test(trimmed) ? Number(trimmed) : null
}

/**
 * The brief entries to write for what changed between `brief` and the form's `values`, each the owner's and active:
 * focus, audience and voice as typed; pillars and avoid as lists; the goal (refused when its day is before `today`,
 * `2026-12-11`); the cadence. A field emptied or left as it was writes nothing.
 */
export const briefWrites = (
  account: AccountId,
  brief: AccountBrief,
  values: BriefValues,
  today: string
): BriefWrites => {
  const writes: Array<MemoryInput> = []
  const write = (field: BriefField, text: string, data?: MemoryData) =>
    writes.push({
      scope: "account",
      account,
      kind: "brief",
      field,
      text,
      source: "owner",
      ...(data === undefined ? {} : { data })
    })

  for (const field of ["focus", "audience", "voice"] as const) {
    const typed = values[field].trim()
    if (typed !== "" && typed !== (brief[field] ?? "")) write(field, typed)
  }
  for (const field of ["pillars", "avoid"] as const) {
    const typed = listOf(values[field])
    if (typed.length > 0 && !sameList(typed, brief[field])) {
      write(field, `${field === "pillars" ? "Pillars" : "Avoid"}: ${typed.join(", ")}`, { _tag: field, values: typed })
    }
  }

  const followers = count(values.goal.followers)
  const by = values.goal.by.trim()
  const goalTyped = values.goal.followers.trim() !== "" || by !== ""
  if (goalTyped) {
    if (followers === null || followers === 0) {
      return { _tag: "Refused", field: "goal", problem: "Say how many followers." }
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(by)) {
      return { _tag: "Refused", field: "goal", problem: "Pick the day to reach it by." }
    }
    if (by < today) return { _tag: "Refused", field: "goal", problem: "That day has passed. Pick one still to come." }
    const same = brief.goal !== null && brief.goal.followers === followers &&
      DateTime.formatIsoDateUtc(brief.goal.by) === by
    if (!same) {
      write("goal", `${followers.toLocaleString("en-GB")} followers by ${by}`, {
        _tag: "goal",
        followers,
        by: DateTime.makeUnsafe(`${by}T23:59:59Z`)
      })
    }
  }

  const counts = [values.cadence.posts, values.cadence.replies, values.cadence.threads, values.cadence.long].map(count)
  if (counts.some((n) => n === null)) return { _tag: "Refused", field: "cadence", problem: "Use whole numbers." }
  const typed = Schema.decodeUnknownOption(Cadence)({
    posts: counts[0] ?? 0,
    replies: counts[1] ?? 0,
    threads: counts[2] ?? 0,
    long: counts[3] ?? 0
  })
  if (Option.isNone(typed)) {
    return {
      _tag: "Refused",
      field: "cadence",
      problem: "Up to 20 posts and 100 replies a day, 14 threads a week and 30 long pieces a month."
    }
  }
  const cadence = typed.value
  const cadenceTyped = cadence.posts + cadence.replies + cadence.threads + cadence.long > 0
  const cadenceSame = brief.cadence !== null && brief.cadence.posts === cadence.posts &&
    brief.cadence.replies === cadence.replies && brief.cadence.threads === cadence.threads &&
    brief.cadence.long === cadence.long
  if (cadenceTyped && !cadenceSame) write("cadence", cadenceLine(cadence), { _tag: "cadence", ...cadence })

  return { _tag: "Writes", writes }
}
