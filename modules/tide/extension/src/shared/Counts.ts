// What the extension captured, counted: per X account and per minute in the background (`background/Tally.ts`), summed
// into today's numbers and the last hour's activity for the popup.

/**
 * What was captured. Posts, people, articles, media, notifications and searches are distinct within a day and an
 * account (a post loaded twice counts once); the rest count each time.
 */
export interface Counts {
  /** Records of any kind: responses, pages opened, posts on screen, clicks. */
  readonly records: number
  readonly posts: number
  readonly people: number
  /** Posts that are X articles. */
  readonly articles: number
  /** Photos, videos and GIFs. */
  readonly media: number
  /** Posts that stayed on screen. */
  readonly seen: number
  /** Pages of a feed: home, a profile, a list, bookmarks. */
  readonly timelines: number
  readonly notifications: number
  /** Distinct search queries. */
  readonly searches: number
  /** Pages of X's analytics. */
  readonly analytics: number
  /** Posts, people and actions in responses that tide couldn't read: X changed what it sends. */
  readonly failures: number
  /** Requests on pages tide reads whose operation it doesn't know: X may have renamed one. */
  readonly unknown: number
}

/** The counts that are distinct within a day and an account. */
export type DistinctKind = "posts" | "people" | "articles" | "media" | "notifications" | "searches"

export const NO_COUNTS: Counts = {
  records: 0,
  posts: 0,
  people: 0,
  articles: 0,
  media: 0,
  seen: 0,
  timelines: 0,
  notifications: 0,
  searches: 0,
  analytics: 0,
  failures: 0,
  unknown: 0
}

/** `a` and `b` added up, count by count. */
export const addCounts = (a: Counts, b: Partial<Counts>): Counts => ({
  records: a.records + (b.records ?? 0),
  posts: a.posts + (b.posts ?? 0),
  people: a.people + (b.people ?? 0),
  articles: a.articles + (b.articles ?? 0),
  media: a.media + (b.media ?? 0),
  seen: a.seen + (b.seen ?? 0),
  timelines: a.timelines + (b.timelines ?? 0),
  notifications: a.notifications + (b.notifications ?? 0),
  searches: a.searches + (b.searches ?? 0),
  analytics: a.analytics + (b.analytics ?? 0),
  // Minutes counted before these two were kept have neither.
  failures: (a.failures ?? 0) + (b.failures ?? 0),
  unknown: (a.unknown ?? 0) + (b.unknown ?? 0)
})

/** What one X account captured in one minute (`minute`: epoch ms / 60000, floored). `null`: signed out. */
export interface MinuteCounts {
  readonly minute: number
  readonly viewerId: string | null
  readonly counts: Counts
}

/** The minutes the popup's activity chart shows, oldest first, the current one last. */
export const HOUR_MINUTES = 60

/** An X account signed in, as captures named it: its handle, and its avatar on X's servers when one showed it. */
export interface Viewer {
  readonly handle: string
  readonly avatarUrl: string | null
}

/** What an X account captured today, and its records in each of the last 60 minutes (oldest first). */
export interface AccountToday {
  readonly viewerId: string | null
  readonly handle: string | null
  readonly avatarUrl: string | null
  readonly counts: Counts
  readonly lastHour: ReadonlyArray<number>
}

/**
 * Each X account's counts since `dayStart` and its records per minute over the hour up to `now`, from the tally's
 * `minutes`; the accounts that captured most first. `viewers` names the accounts captures named.
 */
export const todayOf = (
  minutes: ReadonlyArray<MinuteCounts>,
  viewers: ReadonlyMap<string, Viewer>,
  window: { readonly dayStart: number; readonly now: number }
): ReadonlyArray<AccountToday> => {
  const current = Math.floor(window.now / 60_000)
  const first = current - HOUR_MINUTES + 1
  const dayMinute = Math.ceil(window.dayStart / 60_000)
  const accounts = new Map<string | null, { counts: Counts; lastHour: Array<number> }>()

  for (const row of minutes) {
    if (row.minute > current || (row.minute < dayMinute && row.minute < first)) continue
    const account = accounts.get(row.viewerId) ?? { counts: NO_COUNTS, lastHour: Array<number>(HOUR_MINUTES).fill(0) }
    if (row.minute >= dayMinute) account.counts = addCounts(account.counts, row.counts)
    if (row.minute >= first) {
      account.lastHour[row.minute - first] = (account.lastHour[row.minute - first] ?? 0) + row.counts.records
    }
    accounts.set(row.viewerId, account)
  }

  return [...accounts]
    .map(([viewerId, { counts, lastHour }]) => ({
      viewerId,
      handle: viewerId === null ? null : viewers.get(viewerId)?.handle ?? null,
      avatarUrl: viewerId === null ? null : viewers.get(viewerId)?.avatarUrl ?? null,
      counts,
      lastHour
    }))
    .filter((account) => account.counts.records > 0 || account.lastHour.some((records) => records > 0))
    .sort((a, b) => b.counts.records - a.counts.records)
}

/** Every account's counts and last hour added up. */
export const allOf = (accounts: ReadonlyArray<AccountToday>): Pick<AccountToday, "counts" | "lastHour"> => ({
  counts: accounts.reduce((sum, account) => addCounts(sum, account.counts), NO_COUNTS),
  lastHour: Array.from(
    { length: HOUR_MINUTES },
    (_, index) => accounts.reduce((sum, account) => sum + (account.lastHour[index] ?? 0), 0)
  )
})
