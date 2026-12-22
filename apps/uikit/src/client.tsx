/**
 * Browser entry for the UI kit catalog: mounts the router in strict mode.
 * @stability unstable
 * @since 0.0.1
 */
import { RouterProvider } from "@tanstack/react-router"
import { StrictMode } from "react"
import { createRoot } from "react-dom/client"

import { router } from "./router.tsx"
import "./styles.css"

const root = document.getElementById("app")

if (root) {
  createRoot(root).render(
    <StrictMode>
      <RouterProvider router={router} />
    </StrictMode>
  )
}
