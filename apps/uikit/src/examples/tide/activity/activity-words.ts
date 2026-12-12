import { formatDuration, intervalToDuration } from "date-fns"
import type { ActivityItem } from "../../domain/activity/Activity.ts"
import { profileHandleOf } from "../../domain/x/XAction.ts"

import { clock } from "../time-words.ts"

type Of<K extends ActivityItem["kind"]> = Extract<ActivityItem, { readonly kind: K }>

const authorOf = (post: Of<"read">["post"]): string => post?.author ? `@${post.author.handle}` : "someone"

const hostOf = (href: string | null): string => {
  const url = href === null ? null : URL.parse(href)
  return url === null ? "a link" : url.hostname.replace(/^www\./, "")
}

const actionTitle = (item: Of<"action">): string => {
  const by = authorOf(item.post)
  const who = item.person === null ? by : `@${item.person.handle}`
  switch (item.action) {
    case "post":
      return "Posted"
    case "reply":
      return `Replied to ${by}`
    case "quote":
      return `Quoted ${by}`
    case "like":
      return `Liked a post by ${by}`
    case "unlike":
      return `Unliked a post by ${by}`
    case "repost":
      return `Reposted ${by}`
    case "unrepost":
      return `Undid a repost of ${by}`
    case "bookmark":
      return `Bookmarked a post by ${by}`
    case "unbookmark":
      return `Removed a bookmark on a post by ${by}`
    case "follow":
      return `Followed ${who}`
    case "unfollow":
      return `Unfollowed ${who}`
    case "share":
      return `Shared a post by ${by}`
    case "deletePost":
      return "Deleted a post"
    case "notInterested":
      return `Marked a post by ${by} not interested`
  }
}

const clickTitle = (item: Of<"click">): string => {
  const by = authorOf(item.post)
  switch (item.click) {
    case "openPost":
      return `Opened a post by ${by}`
    case "openProfile": {
      // Older captures kept X's side bar (Home, Profile) as profiles: the link says which it was.
      const handle = profileHandleOf(item.href)
      if (handle !== null) return `Opened @${handle}'s profile`
      if (item.href !== null) return item.label === null ? "Moved to another page" : `Went to ${item.label}`
      return item.label === null ? "Opened a profile" : `Opened ${item.label}'s profile`
    }
    case "externalLink":
      return `Opened ${hostOf(item.href)}`
    case "replyStarted":
      return `Started a reply to ${by}`
    case "postSent":
      return "Sent a post"
    case "shareOpened":
      return `Opened sharing for a post by ${by}`
    case "copyLink":
      return `Copied the link to a post by ${by}`
    case "menu":
      return "Opened a post's menu"
    case "navigate":
      return item.label === null ? "Moved to another page" : `Went to ${item.label}`
    case "tab":
      return item.label === null ? "Switched tabs" : `Switched to ${item.label}`
  }
}

/**
 * One thing done on X, as a short sentence: "Liked a post by @mira_builds", "Searched “effect”".
 *
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export const activityTitle = (item: ActivityItem): string => {
  switch (item.kind) {
    case "action":
      return actionTitle(item)
    case "click":
      return clickTitle(item)
    case "read":
      return `Read a post by ${authorOf(item.post)}`
    case "search":
      return `Searched “${item.query}”`
    case "video":
      return `Watched a video by ${authorOf(item.post)}`
  }
}

/**
 * The measure that goes with it, when there is one: how long a post was read, how far a video was watched.
 *
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export const activityDetail = (item: ActivityItem): string | null => {
  if (item.kind === "read") {
    const seconds = Math.max(1, Math.round(item.dwellMs / 1000))
    return formatDuration(intervalToDuration({ start: 0, end: seconds * 1000 }))
  }
  if (item.kind === "video") {
    if (item.ended) {
      return "To the end"
    }
    return item.durationS === null ? clock(item.furthestS) : `${clock(item.furthestS)} of ${clock(item.durationS)}`
  }
  return null
}
