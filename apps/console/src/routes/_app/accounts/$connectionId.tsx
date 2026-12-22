/**
 * One connected account: its actions, sign-in, app access and recent requests.
 * @stability unstable
 * @since 0.0.1
 */
import { createFileRoute } from "@tanstack/react-router"

import { RouteFailure } from "../../../components/RouteFailure.tsx"
import { accountsAtom } from "../../../features/connections/atoms/accounts.ts"
import { executionsAtom } from "../../../features/connections/atoms/approvals.ts"
import { bindingsAtom } from "../../../features/connections/atoms/bindings.ts"
import { AccountScreen } from "../../../features/connections/screens/AccountScreen.tsx"
import { preload } from "../../../lib/preload.ts"

/**
 * Loads the accounts, the app grants and the tool calls the account reads. The parent route renders the pending state,
 * so this one adds none.
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/accounts/$connectionId")({
  staticData: { page: "accounts", detailPage: true },
  loader: ({ context }) => preload(context.registry, accountsAtom, bindingsAtom, executionsAtom),
  errorComponent: RouteFailure,
  component: AccountScreen
})
