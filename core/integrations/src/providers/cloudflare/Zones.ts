/**
 * Zone-scoped DNS, routing and cache management.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Schema } from "effect"

import { empty, title } from "../Contract.ts"
import { cloudflare, page, resource } from "./Adapter.ts"

const record = Schema.Struct({ record: resource })

const type = Schema.Literals(["A", "AAAA", "CNAME", "TXT"])

const details = Schema.Struct({
  type,
  name: title,
  content: Schema.NonEmptyString.check(Schema.isMaxLength(4096)),
  ttl: Schema.Union([Schema.Literal(1), Schema.Int.check(Schema.isBetween({ minimum: 60, maximum: 86400 }))]),
  proxied: Schema.optionalKey(Schema.Boolean)
}).check(Schema.makeFilter((value) => !(value.type === "TXT" && value.proxied)))

/**
 * Cache purges require an explicit list of files or a separate grant for a zone-wide purge.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const zones = [
  cloudflare("zone", "zone.get", "Inspect the zone and its nameservers.", "Zone Read", "read", empty, () => ({
    path: ""
  })),

  cloudflare(
    "zone",
    "dns.list",
    "List DNS records by name or type.",
    "DNS Read",
    "read",
    Schema.Struct({ ...page.fields, name: Schema.optionalKey(title), type: Schema.optionalKey(type) }),
    (query) => ({ path: "/dns_records", query })
  ),

  cloudflare("zone", "dns.get", "Inspect a DNS record.", "DNS Read", "read", record, ({ record }) => ({
    path: "/dns_records/" + record
  })),

  cloudflare(
    "zone",
    "dns.create",
    "Create an A, AAAA, CNAME or TXT record.",
    "DNS Write",
    "publish",
    details,
    (body) => ({ method: "POST", path: "/dns_records", body })
  ),

  cloudflare(
    "zone",
    "dns.replace",
    "Replace a DNS record.",
    "DNS Write",
    "publish",
    Schema.Struct({ record: resource, details }),
    ({ record, details }) => ({ method: "PUT", path: "/dns_records/" + record, body: details })
  ),

  cloudflare("zone", "dns.delete", "Remove a DNS record.", "DNS Write", "delete", record, ({ record }) => ({
    method: "DELETE",
    path: "/dns_records/" + record
  })),

  cloudflare("zone", "dnssec.get", "Read DNSSEC status.", "DNS Read", "read", empty, () => ({ path: "/dnssec" })),

  cloudflare("zone", "routes.list", "List Worker routes.", "Workers Routes Read", "read", empty, () => ({
    path: "/workers/routes"
  })),

  cloudflare(
    "zone",
    "cache.purgeFiles",
    "Purge cached URLs.",
    "Cache Purge",
    "write",
    Schema.Struct({
      files: Schema.Array(Schema.String.check(Schema.isPattern(/^https?:\/\/[^\s]+$/))).check(
        Schema.isMinLength(1),
        Schema.isMaxLength(30)
      )
    }),
    (body) => ({ method: "POST", path: "/purge_cache", body })
  ),

  cloudflare("zone", "cache.purgeAll", "Purge all cached files in the zone.", "Cache Purge", "write", empty, () => ({
    method: "POST",
    path: "/purge_cache",
    body: { purge_everything: true }
  }))
]
