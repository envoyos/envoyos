/**
 * The setup slice of a Home scenario: an owner who finished setting up earlier, or nobody yet.
 * @stability unstable
 * @since 0.0.1
 */
import type { SetupApp, SetupState } from "@envoyos/protocol/Setup"
import { installOf } from "@envoyos/react-host/setup/preview/Handlers"
import { type Setup, setupIn, untouched } from "@envoyos/react-host/setup/preview/World"

import type { Cast } from "../cast.ts"
import type { World } from "./World.ts"

const catalog = [
  { slug: "tide", name: "Tide", description: "Your X accounts: posts, people and drafts in one place." },
  { slug: "recipes", name: "Recipes", description: "Recipes, meal plans and shopping lists." }
]

/**
 * The setup slice of `cast`. A workspace with an owner set everything up before.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const makeSetup = (cast: Cast, now: number): Setup => cast.owner ? setupIn("complete", now) : untouched

/**
 * The setup state. The apps step counts as soon as the desktop shows an app.
 * @stability unstable
 * @category fixtures
 * @since 0.0.1
 */
export const setupState = ({ desktop, setup: { state } }: World): typeof SetupState.Type => {
  const names = desktop.apps.map((app) => app.name)

  return {
    ...state,
    steps: state.steps.map((item) => {
      if (item.step !== "app") return item
      if (names.length === 0) return { step: item.step, status: item.status === "skipped" ? "skipped" : "notStarted" }

      return { step: item.step, status: "done", summary: names.length > 2 ? names.length + " apps" : names.join(", ") }
    })
  }
}

/**
 * The apps on the desktop, then the catalogue's others. A server without a host agent has no catalogue.
 * @stability unstable
 * @category fixtures
 * @since 0.0.1
 */
export const setupApps = ({ desktop, setup }: World): ReadonlyArray<typeof SetupApp.Type> => [
  ...desktop.apps.map((app) => ({
    slug: app.id,
    name: app.name,
    description: catalog.find((item) => item.slug === app.id)?.description ?? "",
    origin: "https://" + app.host,
    permissions: [],
    install: installOf(setup, app.id)
  })),
  ...setup.state.host === "absent" ? [] : catalog
    .filter((item) => !desktop.apps.some((app) => app.id === item.slug))
    .map((item) => ({
      ...item,
      origin: null,
      digest: "c".repeat(64),
      permissions: ["storage.objects.read", "search.documents.write", "notifications.send"],
      install: installOf(setup, item.slug)
    }))
]

/**
 * `world` with the catalogue app `slug` on the desktop.
 * @stability unstable
 * @category transitions
 * @since 0.0.1
 */
export const withInstalledApp = (world: World, slug: string): World => {
  const app = catalog.find((item) => item.slug === slug)
  if (!app) return world

  const { apps } = world.desktop
  const installation = "00000000-0000-4000-8000-" + String(300 + apps.length).padStart(12, "0")

  return {
    ...world,
    desktop: {
      ...world.desktop,
      apps: [...apps, { id: slug, name: app.name, host: slug + ".example.com", state: "open", installation }]
    }
  }
}
