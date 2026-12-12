import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
import { Panel } from "./Panel.tsx"

export const mountPanel = () => {
  if (document.getElementById("tide-preview-panel") !== null) return

  const host = document.createElement("div")
  host.id = "tide-preview-panel"
  document.body.append(host)
  createRoot(host).render(
    <StrictMode>
      <Panel />
    </StrictMode>
  )
}
