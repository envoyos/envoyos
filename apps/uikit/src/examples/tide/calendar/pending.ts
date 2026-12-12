import type { CalendarDraft, CalendarPost } from "./model.ts"

/** A change the calendar shows before its owner confirms it: a move, a draft scheduled, a post sent back to the tray. */
export type Pending =
  | { readonly kind: "move"; readonly id: string; readonly at: number }
  | { readonly kind: "schedule"; readonly draft: CalendarDraft; readonly at: number }
  | { readonly kind: "unschedule"; readonly post: CalendarPost }

/** The id of the post or draft a pending change is about. */
export const pendingId = (pending: Pending): string =>
  pending.kind === "move" ? pending.id : pending.kind === "schedule" ? pending.draft.id : pending.post.id

/** `posts` and `drafts` as they look with the `pending` changes applied, in order. */
export const withPending = (
  posts: ReadonlyArray<CalendarPost>,
  drafts: ReadonlyArray<CalendarDraft>,
  pending: Iterable<Pending>
): { readonly posts: ReadonlyArray<CalendarPost>; readonly drafts: ReadonlyArray<CalendarDraft> } => {
  let shownPosts = posts
  let shownDrafts = drafts
  for (const change of pending) {
    switch (change.kind) {
      case "move":
        shownPosts = shownPosts.map((post) => post.id === change.id ? { ...post, at: change.at } : post)
        break
      case "schedule": {
        const { draft } = change
        shownDrafts = shownDrafts.filter((other) => other.id !== draft.id)
        shownPosts = [
          ...shownPosts.filter((post) => post.id !== draft.id),
          { ...draft, at: change.at, state: "scheduled" }
        ]
        break
      }
      case "unschedule": {
        const { post } = change
        shownPosts = shownPosts.filter((other) => other.id !== post.id)
        if (!shownDrafts.some((draft) => draft.id === post.id)) {
          shownDrafts = [
            ...shownDrafts,
            { id: post.id, accountId: post.accountId, text: post.text, original: post.original }
          ]
        }
        break
      }
    }
  }
  return { posts: shownPosts, drafts: shownDrafts }
}
