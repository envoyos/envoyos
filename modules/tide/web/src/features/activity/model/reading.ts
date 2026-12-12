// The reading list's words: how long a post held the user, and how often.
import type { ReadPost } from "@envoyos/tide-domain/activity/Activity"

/** A duration of reading as people say it: "4 s", "42 s", "2 min 5 s", "3 min". */
export const dwellWords = (ms: number): string => {
  const seconds = Math.max(1, Math.round(ms / 1000))
  if (seconds < 60) return `${seconds} s`
  const minutes = Math.floor(seconds / 60)
  const rest = seconds % 60
  return rest === 0 ? `${minutes} min` : `${minutes} min ${rest} s`
}

/** Why a post is on the reading list, in a line: "Read for 42 s, 3 times" or "Read for 8 s". */
export const readLine = (read: Pick<ReadPost, "dwellMs" | "views">): string =>
  `Read for ${dwellWords(read.dwellMs)}${
    read.views === 1 ? "" : read.views === 2 ? ", twice" : `, ${read.views} times`
  }`
