// Posts in X's page, as the capture (posts on screen, interface events) and the overlay both find them: the post's
// article, its id from its timestamp's link, and its author from the name's profile link. One place, so a change to
// X's markup is one edit for both.
import type { XPostId } from "@envoyos/tide-domain/Ids"

/** A post in a timeline, a thread or a profile. */
export const POST = "article[data-testid='tweet']"

/** A post may have a text timestamp or just a link to its analytics. Ignore embedded quotes. */
export const postIdOf = (article: Element): XPostId | undefined => {
  for (const link of article.querySelectorAll<HTMLAnchorElement>("a[href*='/status/']")) {
    if (link.closest(POST) !== article || link.parentElement?.closest("[data-testid='quoteTweet'], div[role='link']")) {
      continue
    }
    if (link.origin !== location.origin) continue
    const match = link.pathname.match(/^\/(?:\w+|i\/web)\/status\/(\d+)(?:\/analytics)?$/)
    if (match) return match[1] as XPostId
  }
  return undefined
}

/** The handle of the post's author, from the profile link in its name. */
export const authorOf = (article: Element): string | undefined =>
  article.querySelector("[data-testid='User-Name'] a[href^='/']")?.getAttribute("href")?.slice(1)
