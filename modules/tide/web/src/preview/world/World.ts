// The world one preview tab runs on: the person, their accounts and settings, everything captured for each account,
// and the suggestions built on it. The mock API reads and changes it in place.
import { Account } from "@envoyos/tide-domain/accounts/Account"
import type { SpendRow } from "@envoyos/tide-domain/api/ModelsApi"
import type { TelegramLink } from "@envoyos/tide-domain/api/TelegramApi"
import type { Conversation, Message } from "@envoyos/tide-domain/ask/Conversation"
import type { Cycle } from "@envoyos/tide-domain/cycles/Cycle"
import type { Device } from "@envoyos/tide-domain/devices/Device"
import type { AccountId, XPostId } from "@envoyos/tide-domain/Ids"
import type { MemoryEvent } from "@envoyos/tide-domain/memory/Events"
import type { MemoryEntry } from "@envoyos/tide-domain/memory/Memory"
import type { Mention, Notification } from "@envoyos/tide-domain/mentions/Mention"
import { DEFAULT_NOTIFICATIONS, Settings } from "@envoyos/tide-domain/settings/Settings"
import { User } from "@envoyos/tide-domain/users/User"
import * as DateTime from "effect/DateTime"
import type { Browsing } from "./activityLog.ts"
import { type Cast, type CastAccount, NEW_PERSON } from "./cast.ts"
import { type Growth, noGrowth } from "./growth.ts"
import { accountXId } from "./people.ts"
import type { PostRecord } from "./posts.ts"
import type { SuggestionRecord } from "./suggestions.ts"

const HOUR = 3_600_000
const DAY = 24 * HOUR

/** A conversation with Ask tide and its messages, oldest first. */
export interface AskRecord {
  conversation: Conversation
  messages: Array<Message>
}

/** An account with the numbers its overview shows. */
export interface AccountRecord {
  account: Account
  readonly cast: CastAccount
  followers: number | null
  followersWeekAgo: number | null
  lastCaptureAt: number | null
  analyticsAt: number | null
}

export interface World {
  readonly cast: Cast
  /** When the tab opened: every made-up time counts from it. */
  readonly now: number
  photo?: Uint8Array | null
  user: User
  settings: Settings
  accounts: Array<AccountRecord>
  /** Every captured post, by id. */
  readonly posts: Map<string, PostRecord>
  /** Others' posts in each account's feed, newest first. */
  readonly feeds: Map<AccountId, ReadonlyArray<XPostId>>
  readonly mentions: Map<AccountId, Array<Mention>>
  readonly notifications: Map<AccountId, ReadonlyArray<Notification>>
  suggestions: Array<SuggestionRecord>
  /** Draft images: their links, by media id. */
  readonly media: Map<string, string>
  devices: Array<Device>
  /** The agent's cycles, newest first. */
  cycles: Array<Cycle>
  telegram: TelegramLink | null
  /** What the person did on X with each captured account: sessions and everything in them (`activityLog.ts`). */
  readonly browsing: Map<AccountId, Browsing>
  /** What tide knows, each entry with its history, oldest change first. Changes last for the tab, not a reload. */
  readonly memory: Array<{ entry: MemoryEntry; events: Array<MemoryEvent> }>
  /** Conversations with Ask tide, newest first. Like memory, what changes lasts for the tab, not a reload. */
  asks: Array<AskRecord>
  /** What the server's models spent, by UTC day, job and model, newest first. */
  readonly spend: Array<SpendRow>
  /** Who waits for an answer, the reply windows open, own posts' tags and cadences (`growth.ts`). */
  readonly growth: Growth
  /** Numbers the next made-up id; every id the world makes after it opened counts from here. */
  counter: number
}

/** An account as the API shows it, from its cast. */
const accountOf = (cast: Cast, account: CastAccount, now: number): Account =>
  new Account({
    id: account.id,
    userId: cast.userId,
    xUserId: account.capture === "never" ? null : accountXId(account),
    handle: account.handle,
    colour: account.colour,
    role: account.role ?? "main",
    verifiedAt: account.verified ? DateTime.makeUnsafe(now - (account.ageDays - 1) * DAY) : null,
    createdAt: DateTime.makeUnsafe(now - account.ageDays * DAY),
    archivedAt: null
  })

/** An account's record: its overview's numbers, as old as its capture. */
export const accountRecordOf = (cast: Cast, account: CastAccount, now: number): AccountRecord => {
  const captured = account.capture === "fresh" ? now - 12 * 60_000 : account.capture === "stale" ? now - 3 * DAY : null
  return {
    account: accountOf(cast, account, now),
    cast: account,
    followers: captured === null ? null : account.followers,
    followersWeekAgo: captured === null ? null : account.followers - account.weekGain,
    lastCaptureAt: captured,
    analyticsAt: captured === null ? null : captured - (account.capture === "stale" ? 9 * DAY : 20 * HOUR)
  }
}

/** New person's world as of `now`, in `timeZone` (the browser's): just joined, nothing yet. */
export const newPersonWorld = (now: number, timeZone: string): World => ({
  cast: NEW_PERSON,
  now,
  user: new User({ id: NEW_PERSON.userId, name: NEW_PERSON.userName, createdAt: DateTime.makeUnsafe(now - 70 * DAY) }),
  settings: new Settings({
    timeZone,
    quietHours: { from: "23:00", to: "07:00" },
    notifications: DEFAULT_NOTIFICATIONS
  }),
  accounts: [],
  posts: new Map(),
  feeds: new Map(),
  mentions: new Map(),
  notifications: new Map(),
  suggestions: [],
  media: new Map(),
  devices: [],
  cycles: [],
  telegram: null,
  browsing: new Map(),
  memory: [],
  asks: [],
  spend: [],
  growth: noGrowth(),
  counter: 100_000
})
