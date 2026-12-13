import "../features/account/screens/account.css"
import { createFileRoute } from "@tanstack/react-router"
import { SignIn } from "../features/account/screens/SignIn.tsx"

/**
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/auth")({ component: SignIn })
