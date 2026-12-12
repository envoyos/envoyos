// Mounts one of the extension's pages: the system's light or dark theme (extension pages can't run an inline boot
// script), and the page itself.
import { type ReactNode, StrictMode } from "react"
import { createRoot } from "react-dom/client"
import "./styles.css"

export const mount = (page: ReactNode) => {
  const dark = matchMedia("(prefers-color-scheme: dark)")
  const apply = () => {
    document.documentElement.classList.toggle("dark", dark.matches)
    document.documentElement.style.colorScheme = dark.matches ? "dark" : "light"
  }
  apply()
  dark.addEventListener("change", apply)
  createRoot(document.getElementById("app")!).render(<StrictMode>{page}</StrictMode>)
}
