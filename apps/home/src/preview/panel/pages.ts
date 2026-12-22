/**
 * Every page of Home worth opening, with the session it needs. The panel's Go to list shows them, and the route test
 * opens each one in every scenario.
 * @stability unstable
 * @since 0.0.1
 */
import type { PageList } from "@envoyos/preview/Pages"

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
      ...world.account.guests.length > 0 ?
        [{ label: "Guest desktop", path: "/", session: "guest", hint: "Shows the apps the owner shares." }] :
        []
    ]
  },
  {
    title: "Account",
    pages: [{ label: "Sign in", path: "/auth", session: "signedOut", hint: "Pick the screen in Account." }]
  }
]
