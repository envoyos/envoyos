/**
 * The fixture products that the local edge, the server and release rehearsal enable together.
 *
 * @stability unstable
 * @since 0.0.1
 */
import type { Application } from "@envoyos/protocol/Application"

/**
 * Alpha calls the API host directly and Beta goes through its own same-origin proxy.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const fixtureApplications = (domain: string): ReadonlyArray<Application> => [
  { id: "alpha", name: "Alpha", host: "alpha." + domain, proxy: false, commands: [] },
  { id: "beta", name: "Beta", host: "beta." + domain, proxy: true, commands: [] }
]
