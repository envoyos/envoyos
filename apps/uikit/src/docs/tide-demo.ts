/**
 * Demo data for the kit: my accounts and made-up people, so component demos speak tide's domain
 * (accounts, people, suggestions) instead of placeholder text.
 */

export type AccountKind = "personal" | "product"

export interface Account {
  readonly id: string
  readonly handle: string
  readonly name: string
  readonly kind: AccountKind
  /** Accent used for the account's chip, charts and avatar fallback. */
  readonly color: string
  readonly followers: number
  readonly followersDelta7d: number
  readonly goal: string
  readonly pillars: ReadonlyArray<string>
  /** Minutes since the extension last captured this account. */
  readonly lastCapturedMin: number
  /** Share of the last 15 posts in the anchor topic (0–1). */
  readonly nicheShare: number
}

export type SuggestionKind = "reply" | "mention" | "post" | "thread" | "quote" | "video" | "visual"

export type SuggestionStatus = "proposed" | "kept" | "posted" | "skipped"

export interface Person {
  readonly handle: string
  readonly name: string
  readonly bio: string
  readonly followers: number
  readonly verified: boolean
  /** Do I follow them, and do they follow me (from the account's point of view). */
  readonly following: boolean
  readonly followedBy: boolean
  readonly tier: "inner" | "peer" | "rising" | "big"
  readonly lastContactDays: number
  readonly interactions: number
}

export const ACCOUNTS: ReadonlyArray<Account> = [
  {
    id: "personal",
    handle: "envoy1084",
    name: "Vedant",
    kind: "personal",
    color: "#2f6fed",
    followers: 4_812,
    followersDelta7d: 63,
    goal: "Reach: become the go-to builder voice for Effect + onchain tooling",
    pillars: ["Effect & TypeScript", "Building in public", "Onchain identity"],
    lastCapturedMin: 12,
    nicheShare: 0.8
  },
  {
    id: "namera",
    handle: "namera_ai",
    name: "Namera",
    kind: "product",
    color: "#7c3aed",
    followers: 1_947,
    followersDelta7d: 118,
    goal: "Signups: turn launch-week attention into waitlist joins",
    pillars: ["AI agents", "Product updates", "Agent identity"],
    lastCapturedMin: 95,
    nicheShare: 0.93
  },
  {
    id: "bluechip",
    handle: "bluechip_hq",
    name: "bluechip",
    kind: "product",
    color: "#0b7a52",
    followers: 862,
    followersDelta7d: -4,
    goal: "Community: weekly conversations with collectors",
    pillars: ["Collectors", "Market notes", "Drops"],
    lastCapturedMin: 2_880,
    nicheShare: 0.6
  }
]

export const accountById = (id: string): Account => ACCOUNTS.find((account) => account.id === id) ?? ACCOUNTS[0]!

export const PEOPLE: ReadonlyArray<Person> = [
  {
    handle: "mira_builds",
    name: "Mira Okafor",
    bio: "Typed effects, untyped coffee. DX at a devtools startup.",
    followers: 18_400,
    verified: true,
    following: true,
    followedBy: true,
    tier: "peer",
    lastContactDays: 2,
    interactions: 14
  },
  {
    handle: "kaito_onchain",
    name: "Kaito Mori",
    bio: "Identity, names and the agents that use them.",
    followers: 52_300,
    verified: true,
    following: true,
    followedBy: false,
    tier: "big",
    lastContactDays: 9,
    interactions: 5
  },
  {
    handle: "lena_ships",
    name: "Lena Varga",
    bio: "Indie maker. 3 products, 1 cat, 0 weekends.",
    followers: 3_120,
    verified: false,
    following: true,
    followedBy: true,
    tier: "inner",
    lastContactDays: 1,
    interactions: 31
  },
  {
    handle: "theo_ts",
    name: "Theo Park",
    bio: "Writing about TypeScript internals.",
    followers: 940,
    verified: false,
    following: false,
    followedBy: true,
    tier: "rising",
    lastContactDays: 21,
    interactions: 3
  },
  {
    handle: "sana_agents",
    name: "Sana Rahimi",
    bio: "Agents that pay their own bills. Research @ a lab you know.",
    followers: 27_800,
    verified: true,
    following: false,
    followedBy: false,
    tier: "big",
    lastContactDays: 45,
    interactions: 1
  }
]
