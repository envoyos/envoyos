/**
 * The Accounts page: connected accounts grouped by health.
 * @stability unstable
 * @since 0.0.1
 */
import { createFileRoute } from "@tanstack/react-router"

import { RouteFailure } from "../../components/RouteFailure.tsx"
import { accountsAtom } from "../../features/connections/atoms/accounts.ts"
import { ConnectionsSkeleton } from "../../features/connections/components/ConnectionsSkeleton.tsx"
import { AccountsScreen } from "../../features/connections/screens/AccountsScreen.tsx"
import { preload } from "../../lib/preload.ts"

/**
 * Loads the connected accounts and shows the open account beside the list.
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/accounts")({
  staticData: { page: "accounts", detailPage: true },
  loader: ({ context }) => preload(context.registry, accountsAtom),
  pendingComponent: ConnectionsSkeleton,
  errorComponent: RouteFailure,
  component: AccountsScreen
})
