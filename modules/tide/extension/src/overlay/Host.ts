import { createRoot } from "react-dom/client"
import styles from "./overlay.css?inline"

// Construct one sheet for the tab. The hosts share it, even on a long timeline.
const sheet = new CSSStyleSheet()
sheet.replaceSync(styles)

export const hostAt = (parent: Element, before: Element | null = null) => {
  const host = document.createElement("span")
  host.style.cssText = "display:inline-flex; flex:none; align-self:center"
  const shadow = host.attachShadow({ mode: "closed" })
  shadow.adoptedStyleSheets = [sheet]
  const surface = document.createElement("span")
  surface.style.display = "contents"
  shadow.append(surface)
  for (const name of ["click", "pointerdown", "keydown", "keyup"]) {
    host.addEventListener(name, (event) => event.stopPropagation())
  }
  parent.insertBefore(host, before)
  const root = createRoot(surface)
  const theme = () => {
    const colour = getComputedStyle(document.body).backgroundColor
    const red = Number(colour.match(/\d+/)?.[0] ?? 255)
    const dark = red < 128 && colour !== "rgba(0, 0, 0, 0)"
    surface.className = dark ? "dark" : ""
    surface.style.setProperty("color", "var(--color-fg)")
    if (dark && red > 0) surface.style.setProperty("--color-bg", colour)
    else surface.style.removeProperty("--color-bg")
  }
  theme()
  return {
    host,
    root,
    theme,
    remove: () => {
      root.unmount()
      host.remove()
    }
  }
}
