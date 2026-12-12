// Questions asked of an account's activity log: what was done to each post, and what was done to each person.
import type { ActivityItem, BrowsingSession } from "@envoyos/tide-domain/activity/Activity"
import type { PostCard } from "@envoyos/tide-domain/library/PostCard"
import type * as DateTime from "effect/DateTime"

/** An account's log: its sessions and everything done in them, newest first. */
export interface Browsing {
  readonly sessions: ReadonlyArray<BrowsingSession>
  readonly items: ReadonlyArray<ActivityItem>
  /** Posts bookmarked on X before tide started watching. */
  readonly earlierBookmarks: ReadonlySet<string>
}

/** What an account did to one post: where its log shows it, and the state it left the post in. */
export interface PostActivity {
  read: boolean
  opened: boolean
  liked: boolean
  replied: boolean
  reposted: boolean
  quoted: boolean
  bookmarked: boolean
}

const byPost = new WeakMap<Browsing, ReadonlyMap<string, PostActivity>>()

/** What the log shows of each post it touched, by post id; likes and bookmarks as the last action left them. */
export const activityByPost = (browsing: Browsing): ReadonlyMap<string, PostActivity> => {
  const cached = byPost.get(browsing)
  if (cached !== undefined) return cached

  const found = new Map<string, PostActivity>()
  const of = (id: string) => {
    const known = found.get(id)
    if (known !== undefined) return known
    const fresh = {
      read: false,
      opened: false,
      liked: false,
      replied: false,
      reposted: false,
      quoted: false,
      bookmarked: false
    }
    found.set(id, fresh)
    return fresh
  }
  for (const id of browsing.earlierBookmarks) of(id).bookmarked = true

  // Oldest first, so an undo after a do wins.
  for (const item of browsing.items.toReversed()) {
    const id = item.kind === "search" ? undefined : item.post?.post.id
    if (id === undefined) continue
    const activity = of(id)
    if (item.kind === "read") activity.read = true
    else if (item.kind === "click" && item.click === "openPost") activity.opened = true
    else if (item.kind === "action") {
      switch (item.action) {
        case "like":
          activity.liked = true
          break
        case "unlike":
          activity.liked = false
          break
        case "reply":
          activity.replied = true
          break
        case "repost":
          activity.reposted = true
          break
        case "unrepost":
          activity.reposted = false
          break
        case "quote":
          activity.quoted = true
          break
        case "bookmark":
          activity.bookmarked = true
          break
        case "unbookmark":
          activity.bookmarked = false
          break
      }
    }
  }
  byPost.set(browsing, found)
  return found
}

/** What the account did to a person, as the interaction list shows it. */
export interface InteractionFromAccount {
  readonly handle: string
  readonly kind: "like" | "reply" | "repost" | "quote" | "follow"
  readonly at: DateTime.Utc
  readonly post: PostCard | null
  readonly text: string | null
}

const INTERACTIONS: ReadonlyArray<string> = ["like", "reply", "repost", "quote", "follow"]

/** Everything the account did to people, newest first. */
export const interactionsFromAccount = (browsing: Browsing): ReadonlyArray<InteractionFromAccount> =>
  browsing.items.flatMap((item): ReadonlyArray<InteractionFromAccount> => {
    if (item.kind !== "action" || !INTERACTIONS.includes(item.action)) return []
    const handle = item.action === "follow" ? item.person?.handle : item.post?.author?.handle
    return handle === undefined
      ? []
      : [{
        handle,
        kind: item.action as InteractionFromAccount["kind"],
        at: item.at,
        post: item.post,
        text: item.text
      }]
  })

/** How many of each person's posts the log shows read for at least `minDwellMs`, by handle. */
export const readsByPerson = (browsing: Browsing, minDwellMs: number): ReadonlyMap<string, number> => {
  const counts = new Map<string, number>()
  for (const item of browsing.items) {
    const handle = item.kind === "read" && item.dwellMs >= minDwellMs ? item.post?.author?.handle : undefined
    if (handle !== undefined) counts.set(handle, (counts.get(handle) ?? 0) + 1)
  }
  return counts
}
