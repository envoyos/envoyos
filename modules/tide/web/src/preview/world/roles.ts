// The three people each account has a fixed relationship with, so every smart list is filled in every scenario however
// the log falls: someone it is close to, someone whose posts it reads and never answers, and someone who engages with it
// and is never answered. The log never engages with the last two.
import type { CastAccount } from "./cast.ts"
import { peopleOn } from "./people.ts"

export interface Roles {
  /** The world's person index of whoever the account is close to: they follow each other and talk a lot. */
  readonly inner: number
  /** Whose posts it reads, never engaged. */
  readonly reader: number
  /** Who engages with it, never answered. */
  readonly unanswered: number
}

/** The people of `account`'s topic in each role. */
export const rolesOf = (account: Pick<CastAccount, "topic">): Roles => {
  const people = peopleOn(account.topic)
  return { inner: people[1]!, reader: people[2]!, unanswered: people[3]! }
}
