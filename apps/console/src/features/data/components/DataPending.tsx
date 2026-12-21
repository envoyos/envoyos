/**
 * The pending state of every data route. Route `pendingComponent`s are not code-split, so this module stays light.
 * @stability unstable
 * @since 0.0.1
 */
import { useParams } from "@tanstack/react-router"

import { PageSkeleton } from "../../shell/components/PageSkeleton.tsx"

/**
 * The page's own skeleton, loaded with the page, or the record skeleton when the URL opens one application.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function DataPending() {
  const { appId } = useParams({ strict: false })

  return <PageSkeleton detail={!!appId} />
}
