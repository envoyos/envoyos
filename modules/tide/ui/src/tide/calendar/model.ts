/** An X account the calendar draws: its posts are tinted with its colour. */
export interface CalendarAccount {
  readonly id: string
  readonly handle: string
  /** Any CSS colour; blocks are tinted with it and edged in it. */
  readonly color: string
  /** Its X profile image, when captured: shown on its blocks and drafts. */
  readonly avatarUrl?: string | null
}

/**
 * A post on the calendar: `scheduled` (a suggestion with a reminder, draggable), `posted` (on X already, fixed) or
 * `proposed` (a time tide suggests and nobody picked yet, drawn as a dashed ghost).
 */
export interface CalendarPost {
  readonly id: string
  readonly accountId: string
  /** Epoch milliseconds. */
  readonly at: number
  readonly state: "scheduled" | "posted" | "proposed"
  readonly text: string
  /** An original post (not a reply): only originals count toward the posting limits. */
  readonly original: boolean
  /** A posted post's result, short: "4.1k views". */
  readonly outcome?: string
}

/** An accepted suggestion with no time yet: it waits in the tray until it is dragged onto the grid. */
export interface CalendarDraft {
  readonly id: string
  readonly accountId: string
  readonly text: string
  readonly original: boolean
}

/** The posting limits per account: originals a day, and minutes between two of them (`POSTING_LIMITS` by default). */
export interface PostingLimits {
  readonly originalsPerDay: number
  readonly minutesBetween: number
}

/** The views: a week, three days, a day, and the coming days as a list (the phone's fallback). */
export type CalendarView = "week" | "3day" | "day" | "agenda"
