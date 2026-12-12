// Posts in X's page, as the capture (posts on screen, interface events) and the overlay both find them: the post's
// article, its id from its timestamp's link, and its author from the name's profile link. One place, so a change to
// X's markup is one edit for both.
import type { XPostId } from "@envoyos/tide-domain/Ids"

/** A post in a timeline, a thread or a profile. */
export const POST = "article[data-testid='tweet']"

/** The id of the post an `article` shows: its timestamp links to it. */
export const postIdOf = (article: Element): XPostId | undefined =>
  article.querySelector("a[href*='/status/'] time")?.closest("a")?.getAttribute("href")?.match(/\/status\/(\d+)/)
    ?.[1] as XPostId | undefined

/** The handle of the post's author, from the profile link in its name. */
export const authorOf = (article: Element): string | undefined =>
  article.querySelector("[data-testid='User-Name'] a[href^='/']")?.getAttribute("href")?.slice(1)
