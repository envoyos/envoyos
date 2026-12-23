/**
 * Where a search result opens. Built-in providers link Core routes under `/<app>/…`, which only the app's own host
 * serves to a browser, through its `/api` proxy and its `__Host-<app>` session. Installed apps already link absolute
 * URLs on their own origin.
 *
 * @stability unstable
 * @since 0.0.1
 */
import type { Application } from "@envoyos/protocol/Application"

/**
 * Rewrites each built-in result's link for the host that answers the search:
 * - `"api"`: the API host serves the Core route as it is.
 * - an app id: the app's own host, through its proxy, for its own results.
 * - `"system"`: the owner's search on Home, which serves none of these routes, so the link opens on the result's app
 *   host. A result whose app has no configured host keeps its link.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const resultLinks = <Item extends { readonly app: string; readonly link: string }>(
  items: ReadonlyArray<Item>,
  host: "api" | "system" | (string & {}),
  apps: ReadonlyArray<Pick<Application, "id" | "host">>,
  suffix: string
): ReadonlyArray<Item> =>
  host === "api" ? items : items.map((item) => {
    const prefix = "/" + item.app + "/"
    if (!item.link.startsWith(prefix)) return item

    const proxied = "/api" + item.link.slice(prefix.length - 1)
    if (host === item.app) return { ...item, link: proxied }

    const target = apps.find((app) => app.id === item.app)

    return target ? { ...item, link: "https://" + target.host + suffix + proxied } : item
  })
