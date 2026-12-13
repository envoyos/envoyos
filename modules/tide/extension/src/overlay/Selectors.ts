import type { XPostId } from "@envoyos/tide-domain/Ids"
import { isPrivatePage } from "@envoyos/tide-x/Pages"
import { POST, postIdOf } from "../shared/PostDom.ts"

export const X = {
  post: POST,
  bookmark: "[data-testid='bookmark'], [data-testid='removeBookmark'], button[aria-label*='bookmark' i]",
  actions:
    "[role='group']:has([data-testid='reply'], [data-testid='retweet'], [data-testid='unretweet'], [data-testid='like'], [data-testid='unlike'])",
  reply: "button[data-testid='reply'], [role='button'][data-testid='reply']",
  repost: "[data-testid='retweet'], [data-testid='unretweet']",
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

export const articleOf = (postId: XPostId) =>
  [...document.querySelectorAll(X.post)].find((post) => allowed(post) && postIdOf(post) === postId)

export const editorFor = (button: Element) => {
  for (let scope = button.parentElement; scope && scope !== document.body; scope = scope.parentElement) {
    const editors = scope.querySelectorAll<HTMLElement>(X.editor)
    if (editors.length > 1) return null
    if (editors.length === 1) return allowed(editors[0]!) ? editors[0]! : null
    if (scope.matches(X.dialog) || scope.matches(X.primary)) return null
  }
  return null
}
