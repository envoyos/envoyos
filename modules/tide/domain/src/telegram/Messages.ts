/**
 * What the Telegram remote says, as Markdown: the morning brief, "Is this the post?", what a cycle learned, proposals
 * waiting, the commands' replies, chat and what a button did. Pure wording: the server fills in the values and adds
 * the buttons.
 *
 * @since 0.0.1
 */
import { escapeMarkdown } from "../notifications/Messages.ts"

const handle = (name: string) => `@${escapeMarkdown(name)}`

const quote = (text: string) => escapeMarkdown(text).split("\n").map((line) => `> ${line}`).join("\n")

const cut = (text: string, length: number) => {
  const flat = text.replace(/\s+/g, " ").trim()
  return flat.length > length ? `${flat.slice(0, length - 1)}…` : flat
}

const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString("en")} ${n === 1 ? one : many}`

const dollars = (micros: number) => `$${(micros / 1_000_000).toFixed(2)}`

/**
 * The morning brief: the model's few lines when it wrote them, else each account's facts as the server lists them
 * (already Markdown), and the people waiting the buttons below answer.
 *
 * **Example** (The model's lines and two people waiting)
 *
 * ```ts import.meta.vitest
 * import { assert } from "@effect/vitest"
 * import { morningBriefMessage } from "@envoyos/tide-domain/telegram/Messages"
 *
 * assert.strictEqual(
 *   morningBriefMessage({ text: "Reply to Ana first.", accounts: [], waiting: 2 }),
 *   "**Your morning brief**\n\nReply to Ana first.\n\n2 people are waiting for an answer."
 * )
 * ```
 *
 * @stability unstable
 * @category rendering
 * @since 0.0.1
 */
export const morningBriefMessage = (brief: {
  readonly text: string | null
  readonly accounts: ReadonlyArray<string>
  readonly waiting: number
}): string =>
  [
    "**Your morning brief**",
    ...(brief.text === null ? brief.accounts : [escapeMarkdown(brief.text.trim())]),
    ...(brief.waiting === 0 ?
      [] :
      [`${plural(brief.waiting, "person", "people")} ${brief.waiting === 1 ? "is" : "are"} waiting for an answer.`])
  ].join("\n\n")

/**
 * "Is this the post?": what the account posted, and the suggestion it may be.
 *
 * @stability unstable
 * @category rendering
 * @since 0.0.1
 */
export const matchMessage = (match: {
  readonly account: string
  readonly posted: string
  readonly kept: string
}): string =>
  [
    `**Is this the post?** ${handle(match.account)} posted:`,
    quote(cut(match.posted, 280)),
    "It looks like what you kept:",
    quote(cut(match.kept, 280))
  ].join("\n\n")

/**
 * What a cycle wrote to memory or promoted: each entry in a line, at most three, and how many more.
 *
 * @stability unstable
 * @category rendering
 * @since 0.0.1
 */
export const learnedMessage = (learned: {
  readonly entries: ReadonlyArray<{ readonly text: string; readonly was: "created" | "promoted" }>
  readonly more: number
}): string =>
  [
    "**What tide learned this cycle**",
    learned.entries.map((entry, i) =>
      `${i + 1}. ${entry.was === "created" ? "Saved" : "Now active"}: ${escapeMarkdown(cut(entry.text, 160))}`
    ).join("\n"),
    ...(learned.more === 0 ? [] : [`And ${plural(learned.more, "more entry", "more entries")} in Memory.`]),
    "Undo what's wrong."
  ].join("\n\n")

/**
 * Memory proposals waiting more than three days.
 *
 * **Example** (Three, the oldest for five days)
 *
 * ```ts import.meta.vitest
 * import { assert } from "@effect/vitest"
 * import { proposalsMessage } from "@envoyos/tide-domain/telegram/Messages"
 *
 * assert.strictEqual(
 *   proposalsMessage({ count: 3, oldestDays: 5 }),
 *   "3 memory proposals are waiting, the oldest for 5 days. Accept or reject them with /memory or in Settings."
 * )
 * ```
 *
 * @stability unstable
 * @category rendering
 * @since 0.0.1
 */
export const proposalsMessage = (proposals: { readonly count: number; readonly oldestDays: number }): string =>
  `${plural(proposals.count, "memory proposal")} ${proposals.count === 1 ? "is" : "are"} waiting, the oldest for ` +
  `${plural(proposals.oldestDays, "day")}. Accept or reject them with /memory or in Settings.`

/**
 * `/home`: for each account, what's open, who waits, the reply windows open and today's progress.
 *
 * @stability unstable
 * @category replies
 * @since 0.0.1
 */
export const homeMessage = (
  accounts: ReadonlyArray<{
    readonly account: string
    readonly open: number
    readonly waiting: number
    readonly windows: number
    readonly progress: string | null
  }>
): string =>
  accounts.length === 0 ? "You have no accounts in tide yet. Add one in Settings, Accounts." : [
    "**Home**",
    ...accounts.map((account) =>
      [
        `**${handle(account.account)}**: ${plural(account.open, "suggestion")} open, ${account.waiting} waiting, ` +
        `${plural(account.windows, "reply window")} open.`,
        ...(account.progress === null ? [] : [escapeMarkdown(account.progress)])
      ].join("\n")
    )
  ].join("\n\n")

/**
 * `/waiting`: people waiting for an answer, oldest first, with the account they wait on and for how long.
 *
 * @stability unstable
 * @category replies
 * @since 0.0.1
 */
export const waitingMessage = (
  people: ReadonlyArray<{ readonly person: string; readonly account: string; readonly days: number }>,
  more: number
): string =>
  people.length === 0 ? "Nobody is waiting for an answer." : [
    "**Waiting for an answer**",
    people.map((person, i) =>
      `${i + 1}. ${handle(person.person)} on ${handle(person.account)}, ${
        person.days === 0 ? "today" : `${plural(person.days, "day")}`
      }`
    ).join("\n"),
    ...(more === 0 ? [] : [`And ${more} more in People.`])
  ].join("\n\n")

/**
 * `/memory`: proposals waiting, numbered for their buttons.
 *
 * @stability unstable
 * @category replies
 * @since 0.0.1
 */
export const memoryMessage = (proposals: ReadonlyArray<string>, more: number): string =>
  proposals.length === 0 ? "No memory proposals are waiting." : [
    "**Proposals waiting**",
    proposals.map((text, i) => `${i + 1}. ${escapeMarkdown(cut(text, 200))}`).join("\n"),
    ...(more === 0 ? [] : [`And ${more} more in Settings, Memory.`])
  ].join("\n\n")

/**
 * `/spend`: today's and the month's spend against their caps, and today's by job, most first.
 *
 * @stability unstable
 * @category replies
 * @since 0.0.1
 */
export const spendMessage = (spend: {
  readonly day: { readonly spent: number; readonly cap: number }
  readonly month: { readonly spent: number; readonly cap: number }
  readonly jobs: ReadonlyArray<{ readonly label: string; readonly spent: number }>
}): string =>
  [
    "**AI spend**",
    `Today ${dollars(spend.day.spent)} of ${dollars(spend.day.cap)}. This month ${dollars(spend.month.spent)} of ` +
    `${dollars(spend.month.cap)}.`,
    ...(spend.jobs.length === 0 ?
      [] :
      [spend.jobs.map((job) => `- ${escapeMarkdown(job.label)}: ${dollars(job.spent)}`).join("\n")])
  ].join("\n\n")

/**
 * What the bot does, in five lines.
 *
 * @stability unstable
 * @category replies
 * @since 0.0.1
 */
export const HELP = [
  "I'm tide on your phone. Send me a question, a link to a post on X or a screenshot, and I'll answer with angles.",
  "I send your morning brief, reply windows, reminders and alerts, with buttons. I never post for you.",
  "/home: today per account. /waiting: who waits for an answer. /memory: proposals to accept or reject.",
  "/ask: start a new conversation. /spend: the AI budget. /pause 2h: quiet for a while (/pause off resumes).",
  "/unlink: stop messages to this chat."
].join("\n")

/**
 * What the bot says once a chat is linked.
 *
 * @stability unstable
 * @category replies
 * @since 0.0.1
 */
export const LINKED = "Linked. Ask me anything about your accounts, or send a link to a post on X. Send /help to see " +
  "what else I do."

/**
 * What `/ask` says.
 *
 * @stability unstable
 * @category replies
 * @since 0.0.1
 */
export const ASK_WHAT = "What do you want to ask? Send a question, a link to a post on X or a screenshot."

/**
 * A second message while a turn runs.
 *
 * @stability unstable
 * @category replies
 * @since 0.0.1
 */
export const STILL_ANSWERING = "Still answering your last message."

/**
 * A file that isn't a photo, or one too large.
 *
 * @stability unstable
 * @category replies
 * @since 0.0.1
 */
export const SEND_A_PHOTO = "Send it as a photo under 5 MB."

/**
 * An angle from a chat, as its own message: its text, then why, in italics.
 *
 * @stability unstable
 * @category rendering
 * @since 0.0.1
 */
export const angleMessage = (angle: { readonly text: string; readonly why: string }): string =>
  `${escapeMarkdown(angle.text)}\n\n_${escapeMarkdown(angle.why)}_`

/**
 * What a button did, said under the message it was on.
 *
 * @stability unstable
 * @category replies
 * @since 0.0.1
 */
export const PRESSED = {
  kept: "Kept in Suggestions.",
  keptOpen: "Kept. Open it in X when you're ready, and tide closes it when it sees the post.",
  skipped: "Skipped. It stays in tide if you change your mind.",
  skipWhy: "Why skip it? Your answer helps tide suggest better.",
  matched: "Linked to your post.",
  notMatched: "Not that one. tide keeps looking.",
  undone: "Undone: removed from memory.",
  accepted: "Saved to memory.",
  rejected: "Rejected.",
  gone: "This one is no longer open, so there's nothing to do.",
  expired: "This has expired.",
  used: "Already done."
} as const
