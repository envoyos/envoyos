/**
 * Fill the edge template's security placeholders from the documents this edge will serve.
 * @stability unstable
 * @since 0.0.1
 */
import { sha256Base64 } from "@envoyos/crypto/Digest"
import {
  contentSecurityPolicy,
  inlineScripts,
  permissionsPolicy,
  type PolicyInput,
  transportSecurity
} from "@envoyos/protocol/SecurityPolicy"
import type { NetworkInterfaceInfo } from "node:os"

/**
 * One static document as the edge serves it, after rendering.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface RenderedSite {
  readonly id: "home" | "console" | "share" | "uikit"
  readonly html: string
}

/**
 * The origins one edge start serves.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface EdgeOrigins {
  readonly domain: string
  readonly origins: { readonly api: string; readonly home: string }
}

const placeholders = {
  home: "{$CSP_HOME}",
  console: "{$CSP_CONSOLE}",
  share: "{$CSP_SHARE}",
  uikit: "{$CSP_UIKIT}"
} as const

/**
 * `'sha256-…'` sources for every inline executable script in a document.
 * @stability unstable
 * @category policies
 * @since 0.0.1
 */
export const scriptHashes = (html: string): ReadonlyArray<string> =>
  inlineScripts(html).map((body) => "'sha256-" + sha256Base64(body) + "'")

/**
 * The HSTS header line for a domain. Private `localhost` installations use an internal CA and get none.
 * @stability unstable
 * @category policies
 * @since 0.0.1
 */
export const transportHeader = (domain: string) =>
  domain === "localhost" || domain.endsWith(".localhost")
    ? ""
    : "Strict-Transport-Security \"" + transportSecurity + "\""

/**
 * Placeholder values for one edge start. Hashes come from the exact HTML this edge will serve, so a change to the
 * rendered document cannot drift from its header. `/auth` serves Home's `auth.html` under the auth policy. It differs
 * from `index.html` only in its preload links, so it carries the same inline scripts.
 *
 * @stability unstable
 * @category policies
 * @since 0.0.1
 */
export const edgePolicies = (
  config: EdgeOrigins,
  sites: ReadonlyArray<RenderedSite>,
  storage: string | undefined
): Readonly<Record<string, string>> => {
  const input = (html: string): PolicyInput => ({
    api: config.origins.api,
    home: config.origins.home,
    storage,
    scripts: scriptHashes(html)
  })
  const policies: Record<string, string> = {
    "{$CSP_FRAME}": contentSecurityPolicy("frame", input("")),
    "{$HSTS}": transportHeader(config.domain),
    "{$PERMISSIONS_POLICY}": permissionsPolicy
  }

  for (const { id, html } of sites) {
    policies[placeholders[id]] = contentSecurityPolicy(id, input(html))
    if (id === "home") policies["{$CSP_AUTH}"] = contentSecurityPolicy("auth", input(html))
  }

  return policies
}

/**
 * The subnets of the interface that carries the default route, as `/proc/net/route` and `os.networkInterfaces()`
 * describe them. Front proxies reach the edge on its only non-internal network, and Docker gives internal networks,
 * such as each app's routing network, no default route. So an app that sends a forged `X-Forwarded-For` is never
 * trusted. Without a default route the edge trusts no proxy and keys every request on its peer.
 *
 * @stability unstable
 * @category policies
 * @since 0.0.1
 */
export const frontProxies = (
  routes: string,
  interfaces: NodeJS.Dict<ReadonlyArray<NetworkInterfaceInfo>>
): ReadonlyArray<string> => {
  const route = routes.split("\n").slice(1).map((line) => line.trim().split(/\s+/))
    .find(([, destination, , , , , , mask]) => destination === "00000000" && mask === "00000000")
  const addresses = route?.[0] ? interfaces[route[0]] ?? [] : []

  return addresses
    .filter((address) => !address.internal && !(address.family === "IPv6" && address.scopeid !== 0))
    .flatMap((address) => address.cidr ? [address.cidr] : [])
}

/**
 * Replace every placeholder in an edge template.
 * @stability unstable
 * @category policies
 * @since 0.0.1
 */
export const applyPolicies = (template: string, policies: Readonly<Record<string, string>>): string =>
  Object.entries(policies).reduce((text, [key, value]) => text.replaceAll(key, value), template)

/**
 * The UI kit site, served only with developer tools on.
 * @stability unstable
 * @category configuration
 * @since 0.0.1
 */
export const kitSite = (domain: string) =>
  [
    "http://ui." + domain + ":8080 {",
    "\timport security",
    "\theader Content-Security-Policy \"" + placeholders.uikit + "\"",
    "\troot * /srv/sites/uikit",
    "\ttry_files {path} /index.html",
    "\tfile_server",
    "}"
  ].join("\n")
