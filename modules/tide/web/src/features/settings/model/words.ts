import { appName } from "../../../lib/identity.ts"
// How Settings words what it shows: when something last happened, what a device may do, quiet hours, cycles and the
// alerts Telegram sends.
import type { Scope } from "@envoyos/tide-domain/Auth"
import type { CycleTrigger } from "@envoyos/tide-domain/cycles/Cycle"
import type { AlertKind } from "@envoyos/tide-domain/notifications/Notification"
import type { QuietHours } from "@envoyos/tide-domain/settings/Settings"
import { formatDistanceStrict } from "date-fns"

/** How long ago `at` was, as a sentence's end: "just now", "3 hours ago", "2 days ago". */
export const agoWords = (at: Date, now: Date): string =>
  now.getTime() - at.getTime() < 60_000 ? "just now" : formatDistanceStrict(at, now, { addSuffix: true })

const SCOPE_WORDS: Readonly<Record<Scope, string>> = {
  read: "reads",
  write: "writes",
  ingest: "uploads captures",
  admin: "manages",
  ask: `asks ${appName}`
}

/** What a device token may do, as a short sentence: "Reads and writes", "Uploads captures". */
export const scopeWords = (scopes: ReadonlyArray<Scope>): string => {
  const words = (["read", "write", "ingest", "admin", "ask"] as const).filter((scope) => scopes.includes(scope))
    .map((scope) => SCOPE_WORDS[scope])
  const sentence = words.length <= 1 ? words.join("") : `${words.slice(0, -1).join(", ")} and ${words.at(-1)}`
  return sentence.charAt(0).toUpperCase() + sentence.slice(1)
}

/** Quiet hours as said: "From 23:00 to 07:00", or "Off". */
export const quietHoursWords = (hours: QuietHours | null): string =>
  hours === null ? "Off" : `From ${hours.from} to ${hours.to}`

/** What started a cycle, as Settings says it. */
export const TRIGGERS: Readonly<Record<CycleTrigger, string>> = {
  automation: "Scheduled",
  manual: "Asked for",
  chat: "In a conversation",
  fallback: `${appName}'s fallback`,
  weekly: "Weekly review"
}

/** A cycle's length: "4 min", "under a minute"; `null` while it runs or when it was left unfinished. */
export const cycleLength = (startedAt: Date, finishedAt: Date | null): string | null => {
  if (finishedAt === null) return null
  const minutes = Math.round((finishedAt.getTime() - startedAt.getTime()) / 60_000)
  return minutes < 1 ? "under a minute" : `${minutes} min`
}

/** The alerts Telegram can send, each turned on or off, in the order Settings lists them. */
export const ALERTS: ReadonlyArray<{ readonly kind: AlertKind; readonly label: string; readonly detail?: string }> = [
  { kind: "reminder", label: "Scheduled post reminders" },
  { kind: "replyWindow", label: "Reply windows", detail: "When someone in your circles posts." },
  { kind: "brief", label: "Morning brief" },
  { kind: "milestone", label: "Post and follower milestones" },
  { kind: "captureNudge", label: "Inactive captures" },
  { kind: "agent", label: "Messages from your agent" },
  { kind: "xChanged", label: "X data interruptions", detail: `When ${appName} loses or regains access to X data.` },
  { kind: "missedCycle", label: "Missed cycles" },
  { kind: "spend", label: "Daily or monthly budget reached" },
  { kind: "healthFlag", label: "Account health", detail: "Sudden changes in reach, posting or follows." },
  { kind: "match", label: "Uncertain post matches" },
  { kind: "learned", label: "New memories" },
  { kind: "proposals", label: "Pending memory proposals", detail: "Weekly, for proposals over three days old." }
]

/** The bot's commands, in the order its menu lists them, each with what it does. */
export const TELEGRAM_COMMANDS: ReadonlyArray<{ readonly command: string; readonly does: string }> = [
  { command: "/home", does: "What's open on each account, with a link to Suggestions." },
  { command: "/ask", does: "Starts a new conversation." },
  { command: "/waiting", does: "The people waiting for your reply." },
  { command: "/memory", does: "Proposals to accept or reject." },
  { command: "/pause 2h", does: "Mutes pings and alerts for two hours. Use /pause off to resume." },
  { command: "/spend", does: "What the models spent today and this month." },
  { command: "/help", does: "What the bot does." },
  { command: "/unlink", does: "Stops messages to this chat." }
]

const HOUR = 3_600_000

/** How long Telegram can be paused for, from the pause menu. */
export const PAUSES: ReadonlyArray<{ readonly label: string; readonly hours: number }> = [
  { label: "For an hour", hours: 1 },
  { label: "For 8 hours", hours: 8 },
  { label: "For a day", hours: 24 },
  { label: "For a week", hours: 7 * 24 }
]

/** When a pause of `hours` from `now` ends. */
export const pauseEnd = (now: number, hours: number): Date => new Date(now + hours * HOUR)
