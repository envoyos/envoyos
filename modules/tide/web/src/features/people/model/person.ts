// What the people screens say about a person: how a listed person stands with the account, and their followers over
// time.
import { TZDate } from "@date-fns/tz"
import type { ListedPerson, PersonDetail } from "@envoyos/tide-domain/people/Person"
import { format, formatDistanceStrict } from "date-fns"

const times = (count: number) => count === 1 ? "once" : count === 2 ? "twice" : `${count} times`

/**
 * A listed person's exchanges with the account, in a line: "Engaged with you 4 times, you twice, read 7 of their
 * posts, last 3 hours ago". Only what happened is said.
 */
export const exchangesLine = (
  person: Pick<ListedPerson, "fromThem" | "fromAccount" | "read" | "lastInteractionAt">,
  now: number
): string | null => {
  if (person.fromThem === 0 && person.fromAccount === 0 && person.read === 0 && person.lastInteractionAt !== null) {
    return `Last interaction ${
      formatDistanceStrict(person.lastInteractionAt.epochMilliseconds, now, { addSuffix: true })
    }`
  }
  const parts = [
    person.fromThem === 0 ? null : `Engaged with you ${times(person.fromThem)}`,
    person.fromAccount === 0
      ? null
      : person.fromThem === 0
      ? `You engaged ${times(person.fromAccount)}`
      : `you ${times(person.fromAccount)}`,
    person.read === 0 ? null : `read ${person.read} of their posts`,
    person.lastInteractionAt === null ?
      null :
      `last ${formatDistanceStrict(person.lastInteractionAt.epochMilliseconds, now, { addSuffix: true })}`
  ].filter((part) => part !== null)
  if (parts.length === 0) return null
  const line = parts.join(", ")
  return line.charAt(0).toUpperCase() + line.slice(1)
}

/** A point of the follower chart. */
export interface FollowerPoint {
  readonly value: number
  readonly label: string
  readonly tick: string
}

/** Their follower counts as tide saw them, oldest first, dated in the user's time zone. */
export const followerPoints = (
  history: PersonDetail["history"],
  timeZone: string
): ReadonlyArray<FollowerPoint> =>
  history
    .toSorted((a, b) => a.at.epochMilliseconds - b.at.epochMilliseconds)
    .map((point) => {
      const at = new TZDate(point.at.epochMilliseconds, timeZone)
      return { value: point.followers, label: format(at, "EEE d MMM"), tick: format(at, "d MMM") }
    })
