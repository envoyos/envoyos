/**
 * Every page of Home worth opening, with the session it needs. The panel's Go to list shows them, and the route test
 * opens each one in every scenario.
 * @stability unstable
 * @since 0.0.1
 */
import type { PageList } from "@envoyos/preview/Pages"
import { setupPages } from "@envoyos/react-host/setup/SetupModel"

import { expiredText, sharedText } from "../world/intents.ts"
import type { World } from "../world/World.ts"

/**
 * Home's pages for `world`. A fresh install has no desktop yet, only first setup.
 * @stability unstable
 * @category fixtures
 * @since 0.0.1
 */
export const pages: PageList<World> = (world) => [
  {
    title: "Home",
    pages: [
      ...world.account.owner ?
        [{ label: "Desktop", path: "/", session: "owner", hint: "Set app states in Desktop." }] :
        [],
      ...world.account.owner && world.shell.events.length > 0 ?
        [{ label: "Activity", path: "/activity", session: "owner", hint: "Journal's events, newest first." }] :
        [],
      ...world.account.guests.length > 0 ?
        [{ label: "Guest desktop", path: "/", session: "guest", hint: "Shows the apps the owner shares." }] :
        []
    ]
  },
  ...world.account.owner ?
    [{
      title: "Setup",
      pages: [
        ...setupPages.map((page) => ({ label: page.name, path: "/setup?step=" + page.id, session: "owner" as const })),
        { label: "Finish", path: "/setup?step=finish", session: "owner", hint: "Pick a situation in Setup." }
      ]
    }] :
    [],
  ...world.intents.items.length > 0 ?
    [{
      title: "Open and share",
      pages: [
        { label: "Share a list", path: "/intent/" + sharedText, session: "owner", hint: "Journal shares text." },
        { label: "Expired request", path: "/intent/" + expiredText, session: "owner" }
      ]
    }] :
    [],
  {
    title: "Account",
    pages: [{ label: "Sign in", path: "/auth", session: "signedOut", hint: "Pick the screen in Account." }]
  }
]
