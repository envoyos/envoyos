/**
 * The Retention page in the Data section.
 * @stability unstable
 * @since 0.0.1
 */
import { createFileRoute } from "@tanstack/react-router"

import { RouteFailure } from "../../components/RouteFailure.tsx"
import { retentionAtom } from "../../features/data/atoms/retention.ts"
import { DataPending } from "../../features/data/components/DataPending.tsx"
import { RetentionScreen } from "../../features/data/screens/RetentionScreen.tsx"
import { preload } from "../../lib/preload.ts"

/**
 * The Retention page reads its own data and owns its loading and failure states.
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/retention")({
  staticData: { page: "retention", detailPage: false, ownsData: true },
  loader: ({ context }) => preload(context.registry, retentionAtom),
  pendingComponent: DataPending,
  errorComponent: RouteFailure,
  component: RetentionScreen
})
