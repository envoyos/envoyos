import { createFileRoute } from "@tanstack/react-router"
import { Option, Schema } from "effect"

import { RouteFailure } from "../../components/RouteFailure.tsx"
import { inboxAtom, unreadAtom } from "../../features/activity/atoms/inbox.ts"
import { ActivitySkeleton } from "../../features/activity/components/ActivitySkeleton.tsx"
import { Folder } from "../../features/activity/model/notice.ts"
import { InboxScreen } from "../../features/activity/screens/InboxScreen.tsx"
import { preload } from "../../lib/preload.ts"
import { listSearch } from "../../lib/routeSearch.ts"

const folder = Schema.decodeUnknownOption(Folder)

/**
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/inbox")({
  staticData: { page: "inbox", ownsData: true },
  validateSearch: (search) => ({
    ...listSearch(search),
    folder: Option.getOrElse(folder(search.folder), (): Folder => "all")
  }),
  loaderDeps: ({ search }) => ({ folder: search.folder, before: search.before ?? "" }),
  loader: ({ context, deps }) => preload(context.registry, inboxAtom(deps.folder, deps.before), unreadAtom),
  pendingComponent: ActivitySkeleton,
  errorComponent: RouteFailure,
  component: InboxScreen
})
