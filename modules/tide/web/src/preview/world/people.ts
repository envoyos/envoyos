// The people on X the made-up accounts read, answer and get answered by, and each account's own X profile.
import type { XUserId } from "@envoyos/tide-domain/Ids"
import { XUser } from "@envoyos/tide-domain/x/XUser"
import * as DateTime from "effect/DateTime"
import { avatarOf, bannerOf } from "./art.ts"
import type { CastAccount } from "./cast.ts"
import { xId } from "./ids.ts"

/** Someone on X in the world, with the topic they post about and how each account relates to them. */
export interface PersonSeed {
  readonly handle: string
  readonly name: string
  readonly bio: string
  readonly topic: CastAccount["topic"]
  readonly followers: number
  readonly following: number
  readonly verified: boolean
  readonly hue: number
  readonly location?: string
}

export const PEOPLE: ReadonlyArray<PersonSeed> = [
  {
    handle: "anabuilds",
    name: "Ana Ruiz",
    bio: "Bootstrapping a form builder. $9k MRR. Writing down what works.",
    topic: "indie",
    followers: 48_200,
    following: 812,
    verified: true,
    hue: 12,
    location: "Valencia"
  },
  {
    handle: "kofi_ships",
    name: "Kofi Mensah",
    bio: "Solo dev. Three products, one that pays rent.",
    topic: "indie",
    followers: 9_310,
    following: 1_204,
    verified: true,
    hue: 40
  },
  {
    handle: "jules_ts",
    name: "Jules Moreau",
    bio: "TypeScript, types, and the occasional rant about bundlers.",
    topic: "indie",
    followers: 21_480,
    following: 390,
    verified: true,
    hue: 210,
    location: "Lyon"
  },
  {
    handle: "priya_codes",
    name: "Priya Raman",
    bio: "Building tiny tools for teachers. Previously at a big co.",
    topic: "indie",
    followers: 2_940,
    following: 610,
    verified: false,
    hue: 300
  },
  {
    handle: "samindie",
    name: "Sam Patel",
    bio: "Indie SaaS, mostly B2B. Ask me about churn.",
    topic: "indie",
    followers: 15_060,
    following: 980,
    verified: true,
    hue: 140
  },
  {
    handle: "tessa_dev",
    name: "Tessa Lund",
    bio: "Effect, Postgres and long walks.",
    topic: "indie",
    followers: 4_120,
    following: 302,
    verified: false,
    hue: 190,
    location: "Oslo"
  },
  {
    handle: "ravigrowth",
    name: "Ravi Iyer",
    bio: "Growth for developer tools. Launch teardowns every Tuesday.",
    topic: "launch",
    followers: 31_700,
    following: 1_530,
    verified: true,
    hue: 25
  },
  {
    handle: "lena_product",
    name: "Lena Fischer",
    bio: "PM turned founder. Pricing pages are my love language.",
    topic: "launch",
    followers: 18_900,
    following: 704,
    verified: true,
    hue: 330,
    location: "Berlin"
  },
  {
    handle: "omarfounds",
    name: "Omar Haddad",
    bio: "Launched 11 times on Product Hunt. Won twice.",
    topic: "launch",
    followers: 7_430,
    following: 2_011,
    verified: false,
    hue: 80
  },
  {
    handle: "bea_data",
    name: "Bea Santos",
    bio: "Numbers behind launches. Charts, mostly.",
    topic: "launch",
    followers: 5_880,
    following: 455,
    verified: false,
    hue: 260
  },
  {
    handle: "marco_ops",
    name: "Marco Bianchi",
    bio: "Running a 4-person SaaS from Turin.",
    topic: "launch",
    followers: 1_290,
    following: 380,
    verified: false,
    hue: 160
  },
  {
    handle: "yukidesigns",
    name: "Yuki Tanaka",
    bio: "Design systems at a fintech. Grids, tokens, type.",
    topic: "design",
    followers: 26_300,
    following: 512,
    verified: true,
    hue: 350,
    location: "Tokyo"
  },
  {
    handle: "felix_type",
    name: "Felix Andersson",
    bio: "Type designer. Opinions about kerning.",
    topic: "design",
    followers: 8_740,
    following: 233,
    verified: false,
    hue: 50
  },
  {
    handle: "zoe_ui",
    name: "Zoe Clarke",
    bio: "Interface designer. Making motion feel calm.",
    topic: "design",
    followers: 3_350,
    following: 870,
    verified: false,
    hue: 280
  },
  {
    handle: "hugo_px",
    name: "Hugo Lemaire",
    bio: "Icons, illustrations and small UI kits.",
    topic: "design",
    followers: 1_870,
    following: 640,
    verified: false,
    hue: 100
  },
  {
    handle: "nadia_ml",
    name: "Nadia Petrova",
    bio: "ML engineer who ships side projects on weekends.",
    topic: "indie",
    followers: 62_100,
    following: 420,
    verified: true,
    hue: 225,
    location: "London"
  }
]

const DAY = 86_400_000

/** The X id of the world's `index`th person. */
export const personId = (index: number) => xId(1_000 + index) as XUserId

/** The X id of an account's own profile. */
export const accountXId = (account: Pick<CastAccount, "n">) => xId(100 + account.n) as XUserId

/** The world's `index`th person as X shows them. */
export const personProfile = (index: number, now: number): XUser => {
  const seed = PEOPLE[index]!
  return new XUser({
    id: personId(index),
    handle: seed.handle,
    name: seed.name,
    bio: seed.bio,
    location: seed.location ?? null,
    website: null,
    avatarUrl: avatarOf(seed.name, seed.hue),
    bannerUrl: bannerOf(seed.hue),
    verified: seed.verified,
    verifiedType: seed.verified ? "blue" : null,
    protected: false,
    joinedAt: DateTime.makeUnsafe(now - (900 + index * 97) * DAY),
    followers: seed.followers,
    following: seed.following,
    posts: 1_200 + index * 311,
    likes: 4_000 + index * 523,
    pinnedPostIds: []
  })
}

/** An account's own X profile. */
export const accountProfile = (account: CastAccount, now: number): XUser =>
  new XUser({
    id: accountXId(account),
    handle: account.handle,
    name: account.name,
    bio: null,
    location: null,
    website: null,
    avatarUrl: avatarOf(account.name, account.hue),
    bannerUrl: bannerOf(account.hue),
    verified: account.verified,
    verifiedType: account.verified ? "blue" : null,
    protected: false,
    joinedAt: DateTime.makeUnsafe(now - 1_400 * DAY),
    followers: account.followers,
    following: 420,
    posts: 2_300,
    likes: 9_100,
    pinnedPostIds: []
  })

/** The people who post about `topic`, by their index. */
export const peopleOn = (topic: CastAccount["topic"]): ReadonlyArray<number> =>
  PEOPLE.flatMap((person, index) => person.topic === topic ? [index] : [])
