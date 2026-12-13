import type { XPostId } from "@envoyos/tide-domain/Ids"
import { isPrivatePage } from "@envoyos/tide-x/Pages"
import { POST, postIdOf } from "../shared/PostDom.ts"

export const X = {
  post: `${POST}, [data-testid='cellInnerDiv']`,
  bookmark:
    "[data-engagement-action='bookmark'], [data-testid='bookmark'], [data-testid='removeBookmark'], button[aria-label*='bookmark' i], [role='button'][aria-label*='bookmark' i]",
  actions:
    "[role='group']:has([data-engagement-action='reply'], [data-testid='reply'], [data-testid='retweet'], [data-testid='unretweet'], [data-testid='like'], [data-testid='unlike'])",
  reply: "[data-engagement-action='reply'] button, button[data-testid='reply'], [role='button'][data-testid='reply']",
  repost: "[data-engagement-action='retweet'] button, [data-testid='retweet'], [data-testid='unretweet']",
  quote:
    "[role='menuitem'][href='/compose/post'], [role='menuitem'] a[href='/compose/post'], [data-testid='quoteTweet']",
  editor:
    "[data-testid='tweetTextarea_0'][contenteditable='true'], [data-testid='tweetTextarea_0'] [contenteditable='true']",
  submit: "[data-testid='tweetButton'], [data-testid='tweetButtonInline']",
  drawer: "[data-testid='DMDrawer'], [data-testid='DMConversation'], [data-testid='DmActivityContainer']",
  primary: "[data-testid='primaryColumn']",
  profile: "[data-testid='UserName']",
  hover: "[data-testid='HoverCard']",
  profileLink: "a[href^='/']",
  dialog: "[role='dialog']"
} as const

export const allowed = (element: Element) =>
  element.isConnected && !isPrivatePage(location.pathname) && element.closest(X.drawer) === null

// The focused post can omit its own permalink. X also wraps some reply timestamps in role=link.
export const overlayPostId = (post: Element): XPostId | undefined => {
  const id = postIdOf(post)
  if (id) return id

  for (const time of post.querySelectorAll("time")) {
    const embedded = time.closest("div[role='link']")
    if (embedded && embedded !== post && embedded.querySelector("[data-testid='tweetText']")) continue
    if (time.closest(X.post) !== post || time.closest("[data-testid='quoteTweet']")) continue
    const link = time.closest("a")
    if (!link || link.origin !== location.origin) continue
    const match = link.pathname.match(/^\/(?:\w+|i(?:\/web)?)\/status\/(\d+)\/?$/)
    if (match) return match[1] as XPostId
  }

  const detail = location.pathname.match(/^\/(\w+|i\/web)\/status\/(\d+)\/?$/)
  const column = post.closest(`${X.primary}, main, [role='main']`)
  if (!detail || !column || !post.contains(column.querySelector(X.bookmark))) return
  if (detail[1] !== "i/web" && detail[1] !== "i" && !post.querySelector(`a[href="/${detail[1]}" i]`)) return
  return detail[2] as XPostId
}

// The inner article precedes its cell wrapper when searching backwards.
export const articleOf = (postId: XPostId) =>
  [...document.querySelectorAll(X.post)].findLast((post) =>
    allowed(post) && !post.closest("[data-testid='quoteTweet']") && overlayPostId(post) === postId
  )

export const editorFor = (button: Element) => {
  for (let scope = button.parentElement; scope && scope !== document.body; scope = scope.parentElement) {
    const editors = scope.querySelectorAll<HTMLElement>(X.editor)
    if (editors.length > 1) return null
    if (editors.length === 1) return allowed(editors[0]!) ? editors[0]! : null
    if (scope.matches(X.dialog) || scope.matches(X.primary)) return null
  }
  return null
}
