/**
 * The Inbox page: the owner's messages, one folder and server page at a time.
 * @stability unstable
 * @since 0.0.1
 */
import { createFileRoute } from "@tanstack/react-router"
import { Option, Schema } from "effect"

import { RouteFailure } from "../../components/RouteFailure.tsx"
import { inboxAtom, unreadAtom } from "../../features/activity/atoms/inbox.ts"
import { InboxSkeleton } from "../../features/activity/components/ActivitySkeleton.tsx"
import { Folder } from "../../features/activity/model/notice.ts"
import { InboxScreen } from "../../features/activity/screens/InboxScreen.tsx"
import { preload } from "../../lib/preload.ts"
import { listSearch } from "../../lib/routeSearch.ts"

const folder = Schema.decodeUnknownOption(Folder)

/**
 * Shows one page of the open folder and the unread counts. `?folder=` defaults to every message.
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/inbox")({
  staticData: { page: "inbox" },
  validateSearch: (search) => ({
    ...listSearch(search),
    folder: Option.getOrElse(folder(search.folder), (): Folder => "all")
  }),
  loaderDeps: ({ search }) => ({ folder: search.folder, before: search.before ?? "" }),
  loader: ({ context, deps }) => preload(context.registry, inboxAtom(deps.folder, deps.before), unreadAtom),
  pendingComponent: InboxSkeleton,
  errorComponent: RouteFailure,
  component: InboxScreen
})
