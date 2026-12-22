/**
 * The Backups page: host backups, the recovery kit, credentials a restore suspended and backup reports.
 * @stability unstable
 * @since 0.0.1
 */
import { createFileRoute } from "@tanstack/react-router"

import { RouteFailure } from "../../components/RouteFailure.tsx"
import { recoveryStatusAtom, suspendedCredentialsAtom } from "../../features/data/atoms/recovery.ts"
import { DataPending } from "../../features/data/components/DataPending.tsx"
import { BackupsScreen } from "../../features/data/screens/BackupsScreen.tsx"
import { preload } from "../../lib/preload.ts"

/**
 * Loads the recovery status and the credentials a restore suspended.
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/backups")({
  staticData: { page: "backups", detailPage: true },
  loader: ({ context }) => preload(context.registry, recoveryStatusAtom, suspendedCredentialsAtom),
  pendingComponent: DataPending,
  errorComponent: RouteFailure,
  component: BackupsScreen
})
