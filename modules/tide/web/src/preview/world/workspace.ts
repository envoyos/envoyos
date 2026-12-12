import type { XPostId } from "@envoyos/tide-domain/Ids"
import { type Cast, freshAccount, NEW_PERSON } from "./cast.ts"
import { shapeHeavy } from "./heavy.ts"
import { xId } from "./ids.ts"
import { accountProfile, personProfile } from "./people.ts"
import { analyticsOf, countsOf, makePost, metricsOf } from "./posts.ts"
import { devicesOf } from "./security.ts"
import { heavySpend } from "./spend.ts"
import { accountRecordOf, newPersonWorld, type World } from "./World.ts"

const cast: Cast = {
  ...NEW_PERSON,
  scenario: "heavy",
  accounts: [
    {
      ...freshAccount(1),
      handle: "mayamakes",
      name: "Maya Okafor",
      followers: 4821,
      weekGain: 93,
      capture: "fresh",
      ageDays: 120,
      verified: true
    },
    {
      ...freshAccount(2),
      handle: "paperstudio",
      name: "Paper Studio",
      followers: 930,
      weekGain: 22,
      capture: "stale",
      ageDays: 64,
      topic: "design",
      colour: "#357adc",
      hue: 220
    }
  ]
}

const notes = [
  "The quickest part of shipping was writing the code. Finding the right default took three days.",
  "I switched from a blank canvas to one editable example. The first project now takes two minutes.",
  "How do you keep your design files in sync with the shipped product?",
  "My favourite release this month was a keyboard shortcut.",
  "Three weeks of support requests fit on one page. That page is our roadmap.",
  "I tried moving setup to the first time you need it. Nobody missed the onboarding tour."
]

export function workspace(
  now: number,
  timeZone: string,
  suggest: (world: World, account: string, kind: string, at: number) => void
) {
  const world: World = {
    ...newPersonWorld(now, timeZone),
    cast,
    accounts: cast.accounts.map((account) => accountRecordOf(cast, account, now)),
    devices: devicesOf(cast, cast.userId, now),
    spend: heavySpend(now)
  }

  for (const account of cast.accounts) {
    const feed: Array<XPostId> = []
    for (const [index, text] of notes.entries()) {
      const own = index % 2 === 1
      const at = now - (index + 1) * 3_600_000
      const card = makePost({
        id: xId(5000 + account.n * 100 + index) as XPostId,
        author: own ? accountProfile(account, now) : personProfile(index, now),
        text,
        at,
        counts: countsOf(1500 + index * 547)
      })

      world.posts.set(card.post.id, {
        card,
        seenAt: at,
        seenBy: [account.id],
        own: own ? account.id : null,
        metrics: metricsOf(card.post, now),
        analytics: own ? analyticsOf(card.post, now) : [],
        surface: "profile",
        onTopic: true
      })
      if (!own) feed.push(card.post.id)
    }

    world.feeds.set(account.id, feed)
    for (const [index, kind] of ["post", "thread", "post", "reply", "quote", "post", "article", "post"].entries()) {
      suggest(world, account.id, kind, now - (index + 1) * 60_000)
    }
  }

  return shapeHeavy(world)
}
