/**
 * Cloudflare account inventory and storage provisioning.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Schema } from "effect"

import { empty, limit, title } from "../Contract.ts"
import { cloudflare, page } from "./Adapter.ts"

const account = "cloudflareAccount"

const bucket = Schema.String.check(Schema.isPattern(/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/))

/**
 * Account resource metadata and approved provisioning. No stored values or executable code are returned.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const accounts = [
  cloudflare(account, "account.get", "View the selected account.", "Account Settings Read", "read", empty, () => ({
    path: ""
  })),

  cloudflare(
    account,
    "workers.list",
    "List Worker scripts and metadata.",
    "Workers Scripts Read",
    "read",
    empty,
    () => ({ path: "/workers/scripts" })
  ),

  cloudflare(account, "workers.domains", "List Worker custom domains.", "Workers Scripts Read", "read", empty, () => ({
    path: "/workers/domains"
  })),

  cloudflare(
    account,
    "r2.list",
    "List R2 buckets.",
    "Workers R2 Storage Read",
    "read",
    Schema.Struct({ per_page: limit, cursor: Schema.optionalKey(title) }),
    (query) => ({ path: "/r2/buckets", query })
  ),

  cloudflare(
    account,
    "r2.get",
    "Read bucket information.",
    "Workers R2 Storage Read",
    "read",
    Schema.Struct({ bucket }),
    ({ bucket }) => ({ path: "/r2/buckets/" + bucket })
  ),

  cloudflare(
    account,
    "r2.create",
    "Create a standard R2 bucket.",
    "Workers R2 Storage Write",
    "write",
    Schema.Struct({ name: bucket }),
    (body) => ({ path: "/r2/buckets", method: "POST", body })
  ),

  cloudflare(account, "d1.list", "List D1 databases.", "D1 Read", "read", page, (query) => ({
    path: "/d1/database",
    query
  })),

  cloudflare(
    account,
    "d1.create",
    "Create a D1 database.",
    "D1 Write",
    "write",
    Schema.Struct({ name: title }),
    (body) => ({ path: "/d1/database", method: "POST", body })
  ),

  cloudflare(account, "kv.list", "List Workers KV namespaces.", "Workers KV Storage Read", "read", page, (query) => ({
    path: "/storage/kv/namespaces",
    query
  })),

  cloudflare(
    account,
    "kv.create",
    "Create a Workers KV namespace.",
    "Workers KV Storage Write",
    "write",
    Schema.Struct({ title }),
    (body) => ({ path: "/storage/kv/namespaces", method: "POST", body })
  ),

  cloudflare(account, "queues.list", "List queues.", "Queues Read", "read", page, (query) => ({
    path: "/queues",
    query
  })),

  cloudflare(
    account,
    "queues.create",
    "Create a message queue.",
    "Queues Write",
    "write",
    Schema.Struct({ queue_name: Schema.String.check(Schema.isPattern(/^[a-z0-9-]{1,63}$/)) }),
    (body) => ({ path: "/queues", method: "POST", body })
  )
]
