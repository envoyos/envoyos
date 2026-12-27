/**
 * Home's browser entry: apply the theme and mount the router.
 * @stability unstable
 * @since 0.0.1
 */
import "./styles.css"
import { takeSignInReturn } from "@envoyos/client/ReturnPath"
import { onCaughtError } from "@envoyos/telemetry-browser/CaughtErrors"
import { initializeTheme } from "@envoyos/ui/theme-preference"
import { RouterProvider } from "@tanstack/react-router"
import { createRoot } from "react-dom/client"

import { router } from "./router.tsx"

const container = document.getElementById("root")

if (container === null) throw new Error("Home needs a #root element to mount into.")

// The router reads the address when it mounts, so the page the owner signed in from replaces it first.
const path = takeSignInReturn()
if (path) router.history.replace(path)

initializeTheme(location.pathname.startsWith("/auth") ? "local" : "account")
createRoot(container, { onCaughtError }).render(<RouterProvider router={router} />)
