// Where each account's feeds served a post: the first time it was captured, and later times on other surfaces, at
// different places, now and then as an ad or with a line of social context. Made from the post's id, so a reload serves
// the same ones.
import { Sighting } from "@envoyos/tide-domain/library/PostCard"
import type { Surface } from "@envoyos/tide-domain/x/Surface"
import * as DateTime from "effect/DateTime"
import { PEOPLE } from "./people.ts"
import type { PostRecord } from "./posts.ts"

const HOUR = 3_600_000
const LATER: ReadonlyArray<Surface> = ["following", "search", "explore", "forYou", "list", "profile"]

/** Every sighting of `record` by the accounts that saw it, oldest first, none after `now`. */
export const sightingsOf = (record: PostRecord, now: number): ReadonlyArray<Sighting> => {
  const seed = Number(BigInt(record.card.post.id) % BigInt("997"))
  const person = PEOPLE[seed % PEOPLE.length]!
  const sightings = record.seenBy.flatMap((accountId, accountIndex) => {
    const first = new Sighting({
      accountId,
      surface: record.surface,
      position: (seed + accountIndex) % 12 + 1,
      promoted: seed % 17 === 0,
      socialContext: seed % 5 === 0 ? `${person.name} liked` : null,
      at: DateTime.makeUnsafe(record.seenAt)
    })
    // A post in the notifications is seen once; one in a feed comes back a few times.
    if (record.surface === "notifications") return [first]
    const returns = (seed + accountIndex) % 3 + 1
    return [
      first,
      ...Array.from({ length: returns }, (_, step) => {
        const surface = LATER.filter((each) => each !== record.surface)[(seed + step * 2) % (LATER.length - 1)]!
        return new Sighting({
          accountId,
          surface,
          position: (seed * 3 + step * 5) % 20 + 1,
          promoted: false,
          socialContext: step === 1 ? `${PEOPLE[(seed + 3) % PEOPLE.length]!.name} reposted` : null,
          at: DateTime.makeUnsafe(Math.min(now - 5 * 60_000, record.seenAt + (step + 1) * (5 + seed % 4) * HOUR))
        })
      })
    ]
  })
  return sightings.sort((a, b) => a.at.epochMilliseconds - b.at.epochMilliseconds)
}
