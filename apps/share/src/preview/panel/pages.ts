/**
 * Every link of the scenario, for the panel's Go to list and the route test. Share has one route; a "page" is the
 * link the recipient opens, with the passphrase it needs and what to expect.
 * @stability unstable
 * @since 0.0.1
 */
import type { PageList } from "@envoyos/preview/Pages"

import type { Link, World } from "../world/share.ts"

/**
 * The path that opens `link`, or no link at all.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const linkPath = (link?: Link) => "/#" + (link?.fragment ?? "")

const hintOf = (link: Link) =>
  link.status !== "active"
    ? "The owner " + link.status + " it, so opening it is refused."
    : link.passphrase
    ? "Passphrase: " + link.passphrase + ". Any other is refused."
    : undefined

/**
 * Every link worth opening.
 * @stability unstable
 * @category fixtures
 * @since 0.0.1
 */
export const pages: PageList<World> = (world) => [
  {
    title: "Open a link",
    pages: [
      { label: "No link", path: linkPath(), hint: "Share opened without a link fragment." },
      ...world.links.map((link) => ({ label: link.label, path: linkPath(link), hint: hintOf(link) }))
    ]
  }
]
