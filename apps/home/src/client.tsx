import "./styles.css"
import { RouterProvider } from "@tanstack/react-router"
import { createRoot } from "react-dom/client"
import { initializeTheme } from "./lib/theme.ts"
import { router } from "./router.tsx"

initializeTheme()
createRoot(document.getElementById("root")!).render(<RouterProvider router={router} />)
