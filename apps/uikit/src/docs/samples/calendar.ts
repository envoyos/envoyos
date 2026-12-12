/** Example week for the calendar page: invented posts around this week, on the viewer's clock. */
import type {
  CalendarAccount,
  CalendarDraft,
  CalendarLink,
  CalendarPost
} from "../../examples/tide/calendar/post-calendar.tsx"

import { REFS } from "./accounts.ts"

export const CALENDAR_ACCOUNTS: ReadonlyArray<CalendarAccount> = REFS.map((ref) => ({
  id: ref.id,
  handle: ref.handle,
  color: ref.colour
}))

const [personal, product, community] = CALENDAR_ACCOUNTS.map((account) => account.id) as [string, string, string]

const today = new Date()
/** Epoch milliseconds of `hour:minute` on this week's day `day` (0 is Monday). */
const at = (day: number, hour: number, minute = 0) =>
  new Date(today.getFullYear(), today.getMonth(), today.getDate() - ((today.getDay() + 6) % 7) + day, hour, minute)
    .getTime()

/** The post whose moves the example refuses, to show the rollback. */
export const REFUSED_ID = "post-refused"

export const WEEK_POSTS: ReadonlyArray<CalendarPost> = [
  {
    id: "post-1",
    accountId: personal,
    at: at(0, 9),
    state: "posted",
    text: "Shipping log, week 49: passkeys and the inbox",
    original: true,
    outcome: "4.1k views"
  },
  {
    id: "post-2",
    accountId: product,
    at: at(0, 13, 30),
    state: "posted",
    text: "Namera now reads your calendar",
    original: true,
    outcome: "912 views"
  },
  {
    id: "post-3",
    accountId: personal,
    at: at(1, 10, 30),
    state: "scheduled",
    text: "What I learned porting a calendar instead of writing one",
    original: true
  },
  {
    id: REFUSED_ID,
    accountId: product,
    at: at(2, 11),
    state: "scheduled",
    text: "Launch thread: Namera 1.0 (moves are refused here)",
    original: true
  },
  {
    id: "post-5",
    accountId: community,
    at: at(2, 17),
    state: "scheduled",
    text: "Friday build-in-public call, link inside",
    original: true
  },
  {
    id: "post-6",
    accountId: personal,
    at: at(3, 8, 30),
    state: "proposed",
    text: "Morning thread on Effect services",
    original: true
  },
  {
    id: "post-7",
    accountId: personal,
    at: at(3, 12),
    state: "scheduled",
    text: "Reply to the TanStack thread on hotkeys",
    original: false
  },
  {
    id: "post-8",
    accountId: product,
    at: at(4, 9, 15),
    state: "scheduled",
    text: "Changelog: faster capture, fewer clicks",
    original: true
  },
  {
    id: "post-9",
    accountId: personal,
    at: at(4, 9, 45),
    state: "proposed",
    text: "Your audience is most active now",
    original: true
  },
  {
    id: "post-10",
    accountId: community,
    at: at(5, 11),
    state: "scheduled",
    text: "Weekend reading list",
    original: true
  }
]

/** A day with four originals for one account: past the limit, its header tints. */
export const BUSY_POSTS: ReadonlyArray<CalendarPost> = [
  ...WEEK_POSTS,
  { id: "busy-1", accountId: personal, at: at(1, 8), state: "scheduled", text: "Coffee and commits", original: true },
  {
    id: "busy-2",
    accountId: personal,
    at: at(1, 9),
    state: "scheduled",
    text: "Too close to the 10:30 post",
    original: true
  },
  {
    id: "busy-3",
    accountId: personal,
    at: at(1, 15),
    state: "scheduled",
    text: "Afternoon thread on drag and drop",
    original: true
  },
  {
    id: "busy-4",
    accountId: product,
    at: at(1, 10, 30),
    state: "scheduled",
    text: "Same time, another account",
    original: true
  },
  {
    id: "busy-5",
    accountId: community,
    at: at(1, 10, 45),
    state: "proposed",
    text: "Suggested beside them",
    original: true
  }
]

/** A launch and its quote from the product account on Thursday, and a recap on Friday: planned together. */
export const LINKED_POSTS: ReadonlyArray<CalendarPost> = [
  {
    id: "linked-1",
    accountId: personal,
    at: at(3, 10),
    state: "scheduled",
    text: "Example: Namera 1.0 is out, here's what changed",
    original: true
  },
  {
    id: "linked-2",
    accountId: product,
    at: at(3, 14),
    state: "scheduled",
    text: "Example: quote of the launch post",
    original: true
  },
  {
    id: "linked-3",
    accountId: community,
    at: at(4, 11),
    state: "scheduled",
    text: "Example: what the community asked in launch week",
    original: true
  }
]

export const LINKS: ReadonlyArray<CalendarLink> = [
  { from: "linked-1", to: "linked-2" },
  { from: "linked-2", to: "linked-3" }
]

export const TRAY_DRAFTS: ReadonlyArray<CalendarDraft> = [
  { id: "draft-1", accountId: personal, text: "Why I keep a research folder next to every repo", original: true },
  { id: "draft-2", accountId: product, text: "Three ways Namera saves you a meeting", original: true },
  {
    id: "draft-3",
    accountId: community,
    text: "Reply: congrats on the launch, the onboarding is lovely",
    original: false
  }
]

export const QUIET = { from: "22:00", to: "08:00" } as const
