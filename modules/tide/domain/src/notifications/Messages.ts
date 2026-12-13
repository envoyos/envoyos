/**
 * What tide's Telegram messages say, as Markdown: reminders, alerts and the bot's replies. Pure wording: the server
 * fills in the values and adds the buttons.
 *
 * @since 0.0.1
 */
import * as DateTime from "effect/DateTime"
import type { BriefFacts } from "../brief/Brief.ts"
import { type Draft, textOf } from "../suggestions/Draft.ts"
import type { SuggestionKind } from "../suggestions/Kinds.ts"
import type { SkipReason } from "../suggestions/Lifecycle.ts"

/**
 * Text as Markdown that reads exactly as written: the characters that would start emphasis, code, a link or raw HTML
 * are escaped.
 *
 * **Example** (A handle with underscores)
 *
 * ```ts import.meta.vitest
 * import { assert } from "@effect/vitest"
 * import { escapeMarkdown } from "@envoyos/tide-domain/notifications/Messages"
 *
 * assert.strictEqual(escapeMarkdown("viewer_one *hi*"), "viewer\\_one \\*hi\\*")
 * ```
 *
 * @stability unstable
 * @category rendering
 * @since 0.0.1
 */
export const escapeMarkdown = (text: string): string => text.replace(/[\\`*_~[\]<>|]/g, "\\$&")

const handle = (name: string) => `@${escapeMarkdown(name)}`

const quote = (text: string) => escapeMarkdown(text).split("\n").map((line) => `> ${line}`).join("\n")

/**
 * A post's address on X.
 *
 * @stability unstable
 * @category links
 * @since 0.0.1
 */
export const postUrl = (postId: string): string => `https://x.com/i/status/${postId}`

/**
 * X's compose screen with `text` filled in (and a quoted post's address after it): it opens the X app on a phone,
 * and the user posts it themselves.
 *
 * **Example** (A post with a line break)
 *
 * ```ts import.meta.vitest
 * import { assert } from "@effect/vitest"
 * import { intentUrl } from "@envoyos/tide-domain/notifications/Messages"
 *
 * assert.strictEqual(intentUrl("Typed errors\nfor everyone"), "https://x.com/intent/post?text=Typed%20errors%0Afor%20everyone")
 * ```
 *
 * @stability unstable
 * @category links
 * @since 0.0.1
 */
export const intentUrl = (text: string, quoting?: string): string =>
  `https://x.com/intent/post?text=${encodeURIComponent(text)}${
    quoting === undefined ? "" : `&url=${encodeURIComponent(postUrl(quoting))}`
  }`

/**
 * Opens the composer with a draft. A reply with only an angle opens the target post so the owner can write it.
 * Ideas that aren't posts yet have no link.
 *
 * @stability unstable
 * @category links
 * @since 0.0.1
 */
export const openInX = (suggestion: {
  readonly kind: SuggestionKind
  readonly draft: Draft
  readonly targetPostId: string | null
}): string | null => {
  const text = textOf(suggestion.draft)
  switch (suggestion.kind) {
    case "post":
    case "thread":
      return intentUrl(text)
    case "quote":
      return suggestion.targetPostId === null ? intentUrl(text) : intentUrl(text, suggestion.targetPostId)
    case "reply":
    case "mentionReply":
      if (suggestion.targetPostId === null) return null
      return (suggestion.draft.kind === "reply" || suggestion.draft.kind === "mentionReply") &&
          suggestion.draft.text !== undefined
        ? `${intentUrl(text)}&in_reply_to=${suggestion.targetPostId}`
        : postUrl(suggestion.targetPostId)
    case "videoIdea":
    case "visual":
    case "article":
      return null
  }
}

const KIND_NAMES: Record<SuggestionKind, string> = {
  reply: "reply",
  mentionReply: "reply to a mention",
  post: "post",
  thread: "thread",
  quote: "quote",
  videoIdea: "video idea",
  visual: "visual",
  article: "article"
}

/**
 * A scheduled post's reminder: the account, the time, the draft (a reply's angle, said as one, with a nudge to reply
 * rather than post), each part of a thread, and why now.
 *
 * @stability unstable
 * @category rendering
 * @since 0.0.1
 */
export const reminderMessage = (reminder: {
  readonly handle: string
  readonly time: string
  readonly kind: SuggestionKind
  readonly text: string
  readonly parts: ReadonlyArray<string>
  readonly why: string | null
  readonly images: number
}): string => {
  const reply = reminder.kind === "reply" || reminder.kind === "mentionReply"
  const lines = [
    reply
      ? `**Time to reply on ${handle(reminder.handle)}** (${reminder.time})${
        reminder.kind === "mentionReply" ? ", to a mention" : ""
      }.`
      : `**Time to post on ${handle(reminder.handle)}** (${reminder.time}), a ${KIND_NAMES[reminder.kind]}.`,
    reply ? `The angle to write from, in your own words:\n${quote(reminder.text)}` : quote(reminder.text),
    ...reminder.parts.slice(1).map((part, i) => `Part ${i + 2}:\n${quote(part)}`),
    ...(reminder.why === null ? [] : [`Why now: ${escapeMarkdown(reminder.why)}`]),
    ...(reminder.images === 0 ? [] : [reminder.images === 1 ? "The image is attached." : "The images are attached."])
  ]
  return lines.join("\n\n")
}

/**
 * The reminder once handled: posted, moved, or skipped.
 *
 * @stability unstable
 * @category rendering
 * @since 0.0.1
 */
export const reminderOutcome = (
  outcome:
    | { readonly _tag: "Posted" }
    | { readonly _tag: "Moved"; readonly time: string }
    | { readonly _tag: "Skipped" }
    | { readonly _tag: "Gone" }
): string => {
  switch (outcome._tag) {
    case "Posted":
      return "Marked as posted. tide links it to your post when the extension sees it."
    case "Moved":
      return `Moved to ${outcome.time}. I'll remind you then.`
    case "Skipped":
      return "Skipped. It stays in tide if you change your mind."
    case "Gone":
      return "This one is no longer scheduled, so there's nothing to do."
  }
}

/**
 * A reply window: who posted, what they said in one quoted line, the angle to reply from, and how long it stays fresh
 * ("closes in 1 h 40 min").
 *
 * **Example** (A window with 100 minutes left)
 *
 * ```ts import.meta.vitest
 * import { assert } from "@effect/vitest"
 * import { windowPingMessage } from "@envoyos/tide-domain/notifications/Messages"
 *
 * const message = windowPingMessage({
 *   account: "envoy1084",
 *   author: "cap",
 *   text: "Shipping typed errors today.\nMore soon.",
 *   angle: "Ask what broke first",
 *   minutesLeft: 100
 * })
 * assert.strictEqual(
 *   message,
 *   "**@cap posted, worth a reply from @envoy1084**\n\n> Shipping typed errors today.\n\nAngle: Ask what broke first\n\nCloses in 1 h 40 min."
 * )
 * ```
 *
 * @stability unstable
 * @category rendering
 * @since 0.0.1
 */
export const windowPingMessage = (window: {
  readonly account: string
  readonly author: string
  readonly text: string
  readonly angle: string
  readonly minutesLeft: number
}): string => {
  const hours = Math.floor(window.minutesLeft / 60)
  const minutes = window.minutesLeft % 60
  const left = window.minutesLeft <= 0
    ? "Closing now."
    : `Closes in ${[hours > 0 ? `${hours} h` : "", minutes > 0 ? `${minutes} min` : ""].filter(Boolean).join(" ")}.`
  return [
    `**${handle(window.author)} posted, worth a reply from ${handle(window.account)}**`,
    quote(window.text.split("\n")[0]!.slice(0, 200)),
    `Angle: ${escapeMarkdown(window.angle)}`,
    left
  ].join("\n\n")
}

/**
 * Escape prose and turn standalone X handles into profile links. Never use a URL supplied by the model.
 *
 * @stability unstable
 * @category rendering
 * @since 0.0.1
 */
export const briefLinks = (text: string): string =>
  text.split(/(?<![\w@/])(@[a-zA-Z0-9_]{1,15})(?!\w)/g).map((part, index) =>
    index % 2 === 0 ? escapeMarkdown(part) : `[${escapeMarkdown(part)}](https://x.com/${part.slice(1)})`
  ).join("")

/**
 * Keep each account's most actionable items together, even when a generated summary is available.
 *
 * @stability unstable
 * @category rendering
 * @since 0.0.1
 */
export const briefMessage = (account: string, facts: Pick<BriefFacts, "sections" | "lastCycle">): string => {
  const blocks = [`**Today on ${briefLinks("@" + account)}**`]
  const priority = ["people", "waiting", "results", "plan", "missed", "trends", "read"]
  const sections = facts.sections.filter((section) => section.items.length)
    .toSorted((a, b) => priority.indexOf(a.kind) - priority.indexOf(b.kind))

  const summary = facts.lastCycle?.summary.trim()
  if (summary && sections.length < 2) blocks.push(briefLinks(summary.replace(/\s+/g, " ").slice(0, 160)))

  for (const section of sections.slice(0, 3)) {
    const lines = section.items.slice(0, section.kind === "people" ? 3 : 2).map((item) => {
      const text = item.text.replace(/\s+/g, " ").trim()
      const excerpt = text.length > 140 ? text.slice(0, 139) + "…" : text
      const link = item.postId ? ` [View post](${postUrl(item.postId)})` : ""
      return `- ${briefLinks(excerpt)}${link}`
    })
    blocks.push([`**${escapeMarkdown(section.title)}**`, ...lines].join("\n"))
  }
  return blocks.join("\n\n")
}

/**
 * A post that passed the account's usual reach.
 *
 * @stability unstable
 * @category rendering
 * @since 0.0.1
 */
export const milestoneMessage = (milestone: {
  readonly account: string
  readonly text: string
  readonly impressions: number
  readonly median: number
}): string =>
  [
    `**A post on ${handle(milestone.account)} is doing well**: ${milestone.impressions.toLocaleString("en")} ` +
    `impressions in a day, against ${milestone.median.toLocaleString("en")} for most of its posts.`,
    quote(milestone.text)
  ].join("\n\n")

/**
 * Accounts tide saw nothing of today, or whose analytics are old.
 *
 * @stability unstable
 * @category rendering
 * @since 0.0.1
 */
export const captureNudgeMessage = (nudge: {
  readonly notCaptured: ReadonlyArray<string>
  readonly staleAnalytics: ReadonlyArray<string>
}): string => {
  const list = (names: ReadonlyArray<string>) => names.map(handle).join(", ")
  return [
    ...(nudge.notCaptured.length === 0
      ? []
      : [`tide hasn't seen ${list(nudge.notCaptured)} today. Open X with the extension on to catch up.`]),
    ...(nudge.staleAnalytics.length === 0
      ? []
      : [`The analytics of ${list(nudge.staleAnalytics)} are a week old. Open X's analytics page to refresh them.`])
  ].join("\n\n")
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]

/**
 * No agent cycle finished for `hours`: when the last one did, on the owner's clock, and the likely cause.
 *
 * **Example** (Fifteen hours, the last yesterday morning)
 *
 * ```ts import.meta.vitest
 * import { assert } from "@effect/vitest"
 * import { missedCycleMessage } from "@envoyos/tide-domain/notifications/Messages"
 * import * as DateTime from "effect/DateTime"
 *
 * assert.strictEqual(
 *   missedCycleMessage({
 *     hours: 15,
 *     lastAt: DateTime.makeUnsafe("2026-12-10T08:04:00Z"),
 *     now: DateTime.makeUnsafe("2026-12-11T00:30:00Z"),
 *     timeZone: "UTC"
 *   }),
 *   "No tide cycle has finished for 15 hours (the last at 08:04 yesterday). Is T3 Code running?"
 * )
 * ```
 *
 * @stability unstable
 * @category rendering
 * @since 0.0.1
 */
export const missedCycleMessage = (missed: {
  readonly hours: number
  readonly lastAt: DateTime.Utc
  readonly now: DateTime.Utc
  readonly timeZone: string
}): string => {
  const local = (at: DateTime.Utc) => DateTime.toParts(DateTime.makeZonedUnsafe(at, { timeZone: missed.timeZone }))
  const last = local(missed.lastAt)
  const today = local(missed.now)
  const daysAgo = Math.round(
    (Date.UTC(today.year, today.month - 1, today.day) - Date.UTC(last.year, last.month - 1, last.day)) / 86_400_000
  )
  const time = `${String(last.hour).padStart(2, "0")}:${String(last.minute).padStart(2, "0")}`
  const day = daysAgo === 0
    ? "today"
    : daysAgo === 1
    ? "yesterday"
    : `on ${last.day} ${MONTHS[last.month - 1]}`
  return `No tide cycle has finished for ${missed.hours} hours (the last at ${time} ${day}). Is T3 Code running?`
}

/**
 * What `/pause` says.
 *
 * @stability unstable
 * @category replies
 * @since 0.0.1
 */
export const pausedMessage = (until: string | null): string =>
  until === null
    ? "Resumed. Alerts are on again."
    : `Paused until ${until}. Reminders wait until then too. Send /pause off to resume sooner.`

/**
 * What `/pause` says to something it can't read.
 *
 * @stability unstable
 * @category replies
 * @since 0.0.1
 */
export const PAUSE_HOW = "Say how long: /pause 30m, /pause 2h or /pause 1d (up to 30 days). /pause off resumes."

/**
 * Why a skipped draft was skipped, as its buttons read.
 *
 * @stability unstable
 * @category replies
 * @since 0.0.1
 */
export const SKIP_REASONS: Readonly<Record<SkipReason, string>> = {
  notMyVoice: "Not my voice",
  wrongTopic: "Wrong topic",
  wrongPerson: "Wrong person",
  tooLate: "Too late",
  alreadyDone: "Already done",
  tooSalesy: "Too salesy",
  tooLong: "Too long",
  factuallyWrong: "Not true",
  notNow: "Not now",
  other: "Something else"
}

/**
 * What the bot says to a chat that isn't linked.
 *
 * @stability unstable
 * @category replies
 * @since 0.0.1
 */
export const NOT_LINKED = "This chat isn't linked to tide yet. Open Settings in tide, choose Link Telegram, and " +
  "follow the link from there."

/**
 * What the bot says to a code it can't use.
 *
 * @stability unstable
 * @category replies
 * @since 0.0.1
 */
export const CODE_REFUSED = "That link has run out or was used already. Make a new one in tide's Settings."

/**
 * What the bot says when a code comes from a group.
 *
 * @stability unstable
 * @category replies
 * @since 0.0.1
 */
export const PRIVATE_ONLY = "Link tide in a private chat with me, not a group."

/**
 * What the bot says once a chat is unlinked.
 *
 * @stability unstable
 * @category replies
 * @since 0.0.1
 */
export const UNLINKED = "Unlinked. I won't send anything here until you link a chat again."
