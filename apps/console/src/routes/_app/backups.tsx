import { createFileRoute } from "@tanstack/react-router"

import { RouteFailure } from "../../components/RouteFailure.tsx"
import { recoveryStatusAtom, suspendedCredentialsAtom } from "../../features/data/atoms/recovery.ts"
import { DataPending } from "../../features/data/components/DataPending.tsx"
import { BackupsScreen } from "../../features/data/screens/BackupsScreen.tsx"
import { preload } from "../../lib/preload.ts"

/**
 * The Backups page reads its own data and owns its loading and failure states.
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/backups")({
  staticData: { page: "backups", detailPage: true, ownsData: true },
  loader: ({ context }) => preload(context.registry, recoveryStatusAtom, suspendedCredentialsAtom),
  pendingComponent: DataPending,
  errorComponent: RouteFailure,
  component: BackupsScreen
})
