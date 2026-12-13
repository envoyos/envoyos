// Posts in X's page, as the capture (posts on screen, interface events) and the overlay both find them: the post's
// article, its id from its timestamp's link, and its author from the name's profile link. One place, so a change to
// X's markup is one edit for both.
import type { XPostId } from "@envoyos/tide-domain/Ids"

/** A post in a timeline, a thread or a profile. */
export const POST = "article, [data-testid='tweet']"

/** A post may have a text timestamp or just a link to its analytics. Ignore embedded quotes. */
export const postIdOf = (article: Element): XPostId | undefined => {
  // An analytics link belongs to the post itself. A quote can also have a hidden permalink.
  const links = article.querySelectorAll<HTMLAnchorElement>("a[href*='/status/']")
  for (const link of links) {
    if (
      link.closest(POST) !== article || link.origin !== location.origin || link.closest("[data-testid='quoteTweet']")
    ) continue
    const analytics = link.pathname.match(/^\/(?:\w+|i\/web)\/status\/(\d+)\/analytics\/?$/)
    if (analytics) return analytics[1] as XPostId
  }
  for (const link of links) {
    if (link.getAttribute("aria-hidden") === "true") continue
    const quote = link.parentElement?.closest("[data-testid='quoteTweet'], div[role='link']")
    if (link.closest(POST) !== article || (quote && quote !== article && article.contains(quote))) continue
    if (link.origin !== location.origin) continue
    const match = link.pathname.match(/^\/(?:\w+|i\/web)\/status\/(\d+)(?:\/analytics)?$/)
    if (match) return match[1] as XPostId
  }
  // The focused post can render its timestamp without a permalink. Never assign its URL to a reply.
  const detail = location.pathname.match(/^\/(\w+|i\/web)\/status\/(\d+)\/?$/)
  if (
    detail && article.closest("[data-testid='primaryColumn']")?.querySelector(POST) === article &&
    (detail[1]?.toLowerCase() === authorOf(article)?.toLowerCase() || detail[1] === "i/web")
  ) {
    return detail[2] as XPostId
  }
  return undefined
}

/** The handle of the post's author, from the profile link in its name. */
export const authorOf = (article: Element): string | undefined =>
  article.querySelector(
    "[data-testid='User-Name'] a[href^='/'], a[href^='/']:has(img[src*='pbs.twimg.com/profile_images/'])"
  )?.getAttribute("href")?.match(/^\/(\w{1,15})$/)?.[1]
