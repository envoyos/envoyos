/**
 * Public routing plans and owner decisions. Provider secrets belong only to the encrypted request.
 * @stability unstable
 * @since 0.0.1
 */
import { OwnerId, Uuid } from "@envoyos/sdk/Identifiers"
import { Schema } from "effect"

/**
 * A lowercase DNS name with at least two labels.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const domainName = Schema.String.check(
  Schema.isMaxLength(245),
  Schema.isPattern(/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/)
)

const id = Uuid
const secret = Schema.NonEmptyString.check(Schema.isMaxLength(4096), Schema.isPattern(/^\S+$/))
const names = Schema.Array(Schema.String)

/**
 * Workspace address and its HTTPS transport.
 * @stability unstable
 * @category routing
 * @since 0.0.1
 */
export const Address = Schema.Struct({
  domain: domainName,
  subdomain: Schema.Boolean,
  wildcard: Schema.Boolean,
  transport: Schema.Literals(["managed", "proxy", "tunnel"]),
  target: Schema.NonEmptyString.check(Schema.isMaxLength(253)),
  bind: Schema.optionalKey(Schema.String.check(Schema.isMaxLength(45)))
})

/**
 * Validated route configuration.
 * @stability unstable
 * @category routing
 * @since 0.0.1
 */
export type Address = typeof Address.Type

/**
 * One step of an owner-approved domain move, sent to the host.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const DomainRequest = Schema.Union([
  Schema.Struct({
    action: Schema.Literal("domain"),
    step: Schema.Literal("stage"),
    operation: id,
    current: Schema.String,
    address: Address,
    labels: names,
    cloudflare: Schema.optionalKey(Schema.Struct({
      zone: Schema.String.check(Schema.isPattern(/^[a-f0-9]{32}$/)),
      token: secret
    })),
    connector: Schema.optionalKey(secret)
  }),
  Schema.Struct({
    action: Schema.Literal("domain"),
    operation: id,
    step: Schema.Literals(["check", "approve", "cancel", "activate", "confirm"]),
    revision: Schema.Int
  })
])

/**
 * One step of an owner-approved domain move.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type DomainRequest = typeof DomainRequest.Type

/**
 * Public progress for a single owner-approved move.
 * @stability unstable
 * @category routing
 * @since 0.0.1
 */
export const DomainStatus = Schema.Struct({
  operation: id,
  revision: Schema.Int,
  address: Address,
  before: Address,
  labels: names,
  owner: OwnerId,
  stage: Schema.Literals(["requested", "dns", "tls", "ready", "switching", "verify", "confirmed", "rolledBack"]),
  expires: Schema.Int,
  message: Schema.String,
  changes: names,
  checked: Schema.Int,
  automatic: Schema.Boolean,
  approved: Schema.Boolean,
  switched: Schema.Int
})

/**
 * Public domain operation receipt.
 * @stability unstable
 * @category routing
 * @since 0.0.1
 */
export type DomainStatus = typeof DomainStatus.Type

/**
 * Every host name the workspace serves on `domain`: Home, the platform hosts and one per extra label.
 * @stability unstable
 * @category routing
 * @since 0.0.1
 */
export function hostsFor(
  { domain, subdomain }: Pick<Address, "domain" | "subdomain">,
  labels: ReadonlyArray<string> = []
) {
  return [
    subdomain ? "home." + domain : domain,
    ...["api", "console", "share", "mcp", ...labels].map((label) => label + "." + domain)
  ]
}

/**
 * List the DNS changes needed for the selected hosts.
 * @stability unstable
 * @category routing
 * @since 0.0.1
 */
export function recordsFor(address: Address, labels: ReadonlyArray<string>) {
  const { domain, subdomain, wildcard, target } = address
  const hosts = wildcard ? [...(subdomain ? [] : [domain]), "*." + domain] : hostsFor(address, labels)
  const type = target.includes(":") ? "AAAA" : /^[\d.]+$/.test(target) ? "A" : "CNAME"
  return hosts.map((name) => ({ name, type, content: target, proxied: address.transport === "tunnel" }))
}

// An IPv6 literal has at least two colons and one hex digit, so ":" and "::" never reach DNS as AAAA records.
const isIpv6 = (target: string) => /^[a-f0-9:]+$/.test(target) && /[a-f0-9]/.test(target) && /:.*:/.test(target)

/**
 * Explain a proposed route conflict before submitting the plan.
 * @stability unstable
 * @category routing
 * @since 0.0.1
 */
export function problem(before: Address, next: Address, labels: ReadonlyArray<string>) {
  if (!Schema.is(Address)(next) || next.domain.endsWith(".localhost")) {
    return "Enter a domain without a scheme, port or path."
  }
  if (before.domain === next.domain && before.subdomain === next.subdomain) return "Choose a different Home address."
  if (
    next.transport === "managed" && (next.wildcard || /\.(test|local|invalid|internal|example|lan)$/.test(next.domain))
  ) {
    return "Use explicit public names for managed HTTPS. Use an existing proxy for private names or wildcard certificates."
  }
  if (
    next.transport === "tunnel" && !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}\.cfargotunnel\.com$/.test(next.target)
  ) return "Enter the tunnel UUID followed by .cfargotunnel.com."
  if (
    !isIpv6(next.target) && !/^\d{1,3}(\.\d{1,3}){3}$/.test(next.target) &&
    !Schema.is(domainName)(next.target)
  ) return "Enter the address of your edge or proxy."
  const hosts = hostsFor(next, labels)
  if (hosts.some((host) => host.length > 253) || new Set(hosts).size !== hosts.length) {
    return "An installed app conflicts with a workspace address."
  }
  if (
    before.domain !== next.domain && (hosts.some((host) => hostsFor(before, labels).includes(host)) ||
      (next.wildcard && before.domain.endsWith("." + next.domain)))
  ) {
    return "The new names overlap working routes."
  }
  if (hosts.includes(next.target) || next.target.endsWith("." + next.domain) && next.wildcard) {
    return "A DNS record would point to itself."
  }
}

/**
 * Return the move that holds the host maintenance lock.
 * @stability unstable
 * @category routing
 * @since 0.0.1
 */
export function pendingDomain(status: DomainStatus | undefined) {
  return status && status.stage !== "confirmed" && status.stage !== "rolledBack" ? status : undefined
}

/**
 * A step an owner sends for a move already staged: every `DomainRequest` step except `stage`.
 * @stability unstable
 * @category routing
 * @since 0.0.1
 */
export type DomainStep = Exclude<DomainRequest, { readonly step: "stage" }>["step"]

/**
 * Where a move stands.
 * @stability unstable
 * @category routing
 * @since 0.0.1
 */
export type DomainStage = DomainStatus["stage"]

/**
 * The stage `step` takes a pending move to at `now`, or `undefined` when the move refuses it. The host runs the
 * work behind each answer and the Console preview rehearses it, so both follow the same rules:
 *
 * - `cancel`, or any step once the move expired, rolls it back.
 * - `confirm` finishes a move waiting in `verify`.
 * - `activate` switches a `ready` move and leaves it in `verify`.
 * - `check`, and `approve` while proposed DNS changes wait for approval, run the DNS and HTTPS checks that end in
 *   `ready`. A failed check keeps the stage it reached, and an automatic move whose records still need approval
 *   stops in `dns`.
 *
 * ```ts
 * import { nextDomainStage } from "@envoyos/protocol/Domains"
 *
 * if (nextDomainStage(status, "activate", Date.now()) === "verify") console.log("Ready to switch")
 * ```
 * @stability unstable
 * @category routing
 * @since 0.0.1
 */
export function nextDomainStage(status: DomainStatus, step: DomainStep, now: number): DomainStage | undefined {
  if (!pendingDomain(status)) return
  if (step === "cancel" || status.expires <= now) return "rolledBack"
  if (step === "confirm") return status.stage === "verify" ? "confirmed" : undefined
  if (step === "activate") return status.stage === "ready" ? "verify" : undefined
  if (status.stage === "verify" || status.stage === "switching") return
  if (step === "check" || (status.changes.length > 0 && !status.approved)) return "ready"
}
