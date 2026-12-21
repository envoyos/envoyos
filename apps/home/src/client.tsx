import "./styles.css"
import { initializeTheme } from "@envoyos/ui/theme-preference"
import { RouterProvider } from "@tanstack/react-router"
import { createRoot } from "react-dom/client"
import { router } from "./router.tsx"

initializeTheme(location.pathname.startsWith("/auth") ? "local" : "account")
createRoot(document.getElementById("root")!).render(<RouterProvider router={router} />)
