/**
 * Sign-in, setup, recovery and account settings share the account desktop.
 * @stability unstable
 * @since 0.0.1
 */
import "../features/account/screens/account.css"
import { createFileRoute } from "@tanstack/react-router"

import { AccountDesktop } from "../features/account/screens/AccountDesktop.tsx"

/**
 * The `/auth` route.
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/auth")({ component: AccountDesktop })
