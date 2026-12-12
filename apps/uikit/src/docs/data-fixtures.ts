import type { Person, SuggestionKind, SuggestionStatus } from "./tide-demo.ts"

import { ACCOUNTS, PEOPLE } from "./tide-demo.ts"

/** Same sequence every load, so demos and screenshots never shift. */
function random(seed: number): () => number {
  let state = seed
  return () => {
    state = (state + 0x6d2b79f5) | 0
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state)
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4_294_967_296
  }
}

const END = Date.UTC(2026, 11, 7)
const DAY = 86_400_000
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]

export function dayLabel(time: number): string {
  const date = new Date(time)
  return `${MONTHS[date.getUTCMonth()] ?? ""} ${date.getUTCDate()}`
}

/** tide's demo people plus a few more made-up ones, for lists that need more than five rows. */
export const CONTACTS: ReadonlyArray<Person> = [
  ...PEOPLE,
  {
    handle: "noor_designs",
    name: "Noor Haddad",
    bio: "Design engineer. Motion, type and small details.",
    followers: 8_750,
    verified: false,
    following: true,
    followedBy: true,
    tier: "peer",
    lastContactDays: 4,
    interactions: 9
  },
  {
    handle: "felix_writes",
    name: "Felix Brandt",
    bio: "Technical writer turned founder.",
    followers: 2_410,
    verified: false,
    following: false,
    followedBy: true,
    tier: "rising",
    lastContactDays: 12,
    interactions: 4
  },
  {
    handle: "ines_dev",
    name: "Inês Costa",
    bio: "Open source maintainer. Mostly parsers.",
    followers: 11_900,
    verified: true,
    following: true,
    followedBy: false,
    tier: "peer",
    lastContactDays: 6,
    interactions: 7
  },
  {
    handle: "omar_growth",
    name: "Omar Siddiqui",
    bio: "Growth for devtools. Charts, mostly.",
    followers: 33_600,
    verified: true,
    following: false,
    followedBy: false,
    tier: "big",
    lastContactDays: 30,
    interactions: 2
  },
  {
    handle: "yuki_makes",
    name: "Yuki Tanaka",
    bio: "Shipping one small app a month.",
    followers: 1_380,
    verified: false,
    following: true,
    followedBy: true,
    tier: "inner",
    lastContactDays: 3,
    interactions: 18
  }
]

const rand = random(7)
const DAYS = 90

/** New followers a day, and how many of them arrived from a reply. */
export const DAILY = Array.from({ length: DAYS }, (_, index) => {
  const time = END - (DAYS - 1 - index) * DAY
  const trend = 18 + index * 0.55
  const weekly = Math.sin((index / 7) * Math.PI * 2) * 6
  const followers = Math.max(2, Math.round(trend + weekly + rand() * 14))
  const fromReplies = Math.max(1, Math.round(followers * (0.55 + rand() * 0.25)))
  return { time, label: dayLabel(time), followers, fromReplies }
})

export const RANGES = { "7D": 7, "30D": 30, "90D": 90 } as const
export type Range = keyof typeof RANGES

export const WEEKLY_VIEWS = Array.from({ length: 12 }, (_, index) => {
  const time = END - (11 - index) * 7 * DAY
  return {
    label: dayLabel(time),
    views: Math.round((18 + index * 4 + rand() * 14) * 1000)
  }
})

export type ChartColor = "accent" | "sky" | "leaf" | "sun" | "ember"

/** Where the last 30 days of views came from, by what was posted. */
export const VIEWS_BY_FORMAT: ReadonlyArray<{
  readonly format: SuggestionKind
  readonly label: string
  readonly views: number
  readonly color: ChartColor
}> = [
  { format: "reply", label: "Replies", views: 128_400, color: "sky" },
  { format: "post", label: "Posts", views: 61_200, color: "ember" },
  { format: "thread", label: "Threads", views: 43_800, color: "accent" },
  { format: "quote", label: "Quotes", views: 20_700, color: "leaf" },
  { format: "video", label: "Videos", views: 11_900, color: "sun" }
]

export interface SuggestionRow {
  readonly id: string
  readonly angle: string
  readonly account: string
  readonly accountColor: string
  readonly kind: SuggestionKind
  readonly status: SuggestionStatus
  readonly suggested: number
  /** Views once posted; zero until then. */
  readonly views: number
}

const STATUS: ReadonlyArray<SuggestionStatus> = [
  "proposed",
  "proposed",
  "kept",
  "posted",
  "posted",
  "skipped"
]
const KINDS: ReadonlyArray<SuggestionKind> = ["reply", "reply", "reply", "post", "thread", "quote", "mention"]

const ANGLES = [
  "Share the before/after from the capture parser",
  "Names as an agent's stable identity",
  "What I learned capturing my own X data",
  "Weekly collector question to restart conversations",
  "Typed errors made retries a match on the tag",
  "Why tsgo changed how I structure packages",
  "Launch-week lessons, numbers included",
  "Ask what onboarding step people skip first",
  "Thread: one month of building in public",
  "Quote the agent-identity question with Namera's answer",
  "Thank the people who replied to Monday's thread",
  "Small wins: 5k followers and what moved it",
  "Reply with the Schedule snippet, not a link",
  "Collector spotlight: the oldest piece in a collection"
] as const

const isMeasured = (status: SuggestionStatus) => status === "posted"

export const SUGGESTION_ROWS: ReadonlyArray<SuggestionRow> = ANGLES.map((angle, index) => {
  const account = ACCOUNTS[index % ACCOUNTS.length] ?? ACCOUNTS[0]!
  const status = STATUS[index % STATUS.length] ?? "proposed"
  return {
    id: `s${index}`,
    angle,
    account: account.handle,
    accountColor: account.color,
    kind: KINDS[index % KINDS.length] ?? "reply",
    status,
    suggested: END - (index * 3 + 1) * DAY - index * 3_600_000,
    views: isMeasured(status) ? [2_400, 9_100, 640, 18_300][index % 4] ?? 0 : 0
  }
})

const TOPICS = [
  "retries",
  "typed errors",
  "onboarding",
  "launch week",
  "agent identity",
  "tsgo",
  "collectors",
  "build in public",
  "pricing",
  "docs",
  "hiring",
  "metrics"
] as const

const OPENERS = ["Reply on", "Thread about", "Post on", "Quote about", "Ask about", "Recap of"] as const

export function manySuggestions(count: number): ReadonlyArray<SuggestionRow> {
  const next = random(42)
  const pick = <T>(list: ReadonlyArray<T>): T => list[Math.floor(next() * list.length)] as T
  return Array.from({ length: count }, (_, index) => {
    const account = pick(ACCOUNTS)
    const status = pick(STATUS)
    return {
      id: String(index),
      angle: `${pick(OPENERS)} ${pick(TOPICS)} #${index + 1}`,
      account: account.handle,
      accountColor: account.color,
      kind: pick(KINDS),
      status,
      suggested: END - Math.floor(next() * 365) * DAY,
      views: isMeasured(status) ? Math.round(next() * 40_000) : 0
    }
  })
}

export function formatDate(time: number): string {
  const date = new Date(time)
  return `${MONTHS[date.getUTCMonth()] ?? ""} ${date.getUTCDate()}, ${date.getUTCFullYear()}`
}

const COMPACT = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 })

/** X's style: 12.4K views, 940 replies. */
export function formatCount(value: number): string {
  return COMPACT.format(value)
}
