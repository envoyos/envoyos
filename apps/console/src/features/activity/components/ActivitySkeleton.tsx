/**
 * The Inbox and Activity pending states. Route `pendingComponent`s are not code-split, so this module stays light.
 * @stability unstable
 * @since 0.0.1
 */
import { useScreen } from "../../../hooks/useScreen.ts"
import { ListSkeleton } from "../../shell/components/PageSkeleton.tsx"

/**
 * The activity timeline skeleton.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ActivitySkeleton() {
  return <ListSkeleton layout="timeline" />
}

/**
 * The inbox skeleton, shorter for the unread folder.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function InboxSkeleton() {
  const unread = useScreen().view.inbox === "unread"
  return <ListSkeleton rows={unread ? 2 : 4} lanes={unread ? [2] : [2, 2]} />
}
