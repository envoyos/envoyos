/**
 * Which mark an application label renders.
 */
import { assert, it } from "@effect/vitest"
import { renderToStaticMarkup } from "react-dom/server"

import { AppIdentities, AppLabel } from "../src/AppLabel.tsx"

const render = (app: string, identity: { name: string; origin?: string; icon?: string }) =>
  renderToStaticMarkup(
    <AppIdentities value={new Map([[app, identity]])}>
      <AppLabel app={app} />
    </AppIdentities>
  )

it("renders the icon an installation supplies", () => {
  const html = render("notes", { name: "Notes", origin: "https://notes.example.org", icon: "/icon.svg" })

  assert.include(html, "<img src=\"https://notes.example.org/icon.svg\"")
  assert.include(html, "Notes")
})

it("renders the generic mark, not a product mark, for an app without an icon", () => {
  const html = render("tide", { name: "Tide" })

  assert.notInclude(html, "<img")
  assert.include(html, "<svg")
  assert.notInclude(html, "bg-white")
})
