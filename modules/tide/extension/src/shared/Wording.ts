// How the popup and options pages say times, sizes and where the extension stands.
import type { Status } from "./Status.ts"

const relative = new Intl.RelativeTimeFormat("en", { numeric: "auto" })

/** `at` relative to `now`, as people say it: "just now", "2 minutes ago", "in 5 minutes", "yesterday". */
export const whenOf = (at: number, now: number): string => {
  const seconds = Math.round((at - now) / 1000)
  if (Math.abs(seconds) < 45) return "just now"
  const minutes = Math.round(seconds / 60)
  if (Math.abs(minutes) < 60) return relative.format(minutes, "minute")
  const hours = Math.round(minutes / 60)
  if (Math.abs(hours) < 24) return relative.format(hours, "hour")
  return relative.format(Math.round(hours / 24), "day")
}

/** A size in bytes, in the largest unit under a thousand: "820 KB", "3.4 MB". */
export const sizeOf = (bytes: number): string => {
  if (bytes < 1000) return `${bytes} B`
  const units = ["KB", "MB", "GB"]
  let value = bytes / 1000
  let unit = 0
  while (value >= 1000 && unit < units.length - 1) {
    value /= 1000
    unit += 1
  }
  return `${value < 10 ? value.toFixed(1) : Math.round(value)} ${units[unit]}`
}

/** The badge tones a state is shown in (`@envoyos/tide-ui/badge`). */
export type StateTone = "live" | "paused" | "neutral" | "danger" | "info"

/** Where the extension stands, in a word or two for the badge and, when there is more to say, a sentence. */
export interface StateWords {
  readonly tone: StateTone
  readonly label: string
  readonly detail: string | null
}

/** When the next upload is tried, as a sentence: "Trying again in 14 minutes." */
export const retryWords = (retryAt: number | null, now: number): string =>
  retryAt === null || retryAt - now < 45_000 ? "Trying again now." : `Trying again ${whenOf(retryAt, now)}.`

/** How `status` reads at `now`: paused and offline first, since they hold whatever the connection is. */
export const stateOf = (
  status: Pick<Status, "paused" | "offline" | "connection" | "lastError" | "retryAt">,
  now: number
): StateWords => {
  if (status.paused) return { tone: "paused", label: "Paused", detail: "Nothing is captured while paused." }
  if (status.offline) return { tone: "info", label: "Offline", detail: "Nothing is sent. Captures stay here." }
  switch (status.connection) {
    case "none":
      return { tone: "neutral", label: "Not connected", detail: "Pair with a code from tide's Settings, Devices." }
    case "checking":
      return { tone: "info", label: "Checking", detail: null }
    case "rejected":
      return {
        tone: "danger",
        label: "Pair again",
        detail: status.lastError?.message ?? "tide refused this device. Pair it again with a new code."
      }
    case "unreachable":
      return { tone: "paused", label: "Can't reach tide", detail: retryWords(status.retryAt, now) }
    case "connected":
      return { tone: "live", label: "Live", detail: status.lastError?.message ?? null }
  }
}

/**
 * A warning when today's captures hint X changed something: responses tide couldn't read, or requests on pages tide
 * reads whose operation it doesn't know (X may have renamed one). `null` when neither happened.
 */
export const driftOf = (counts: { readonly failures: number; readonly unknown: number }): string | null => {
  const parts = [
    counts.failures === 0 ?
      null :
      `${counts.failures.toLocaleString()} ${
        counts.failures === 1 ? "thing" : "things"
      } in X's responses couldn't be read`,
    counts.unknown === 0 ?
      null :
      `${counts.unknown.toLocaleString()} ${
        counts.unknown === 1 ? "request" : "requests"
      } on pages tide reads had a name it doesn't know`
  ].filter((part) => part !== null)
  if (parts.length === 0) return null
  return `X may have changed something today: ${
    parts.join(", and ")
  }. tide keeps them and shows the details in Settings, Extension.`
}
