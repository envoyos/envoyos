/**
 * Domain assignments and ownership verification scoped to one Vercel project.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Schema } from "effect"

import { page, project } from "./Adapter.ts"

const domain = Schema.Struct({
  name: Schema.String.check(
    Schema.isMaxLength(253),
    Schema.isPattern(/^(?:[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?\.)+[a-zA-Z]{2,63}$/)
  )
})

/**
 * Domains can be assigned, verified or removed only within the approved project.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const domains = [
  project("domains.list", "List project domains.", "read", page, (id, query) => ({
    path: "/v9/projects/" + id + "/domains",
    query
  })),

  project(
    "domains.get",
    "Read a domain assignment and its verification requirements.",
    "read",
    domain,
    (id, { name }) => ({ path: "/v9/projects/" + id + "/domains/" + name })
  ),

  project("domains.add", "Assign a domain to the project.", "publish", domain, (id, body) => ({
    method: "POST",
    path: "/v10/projects/" + id + "/domains",
    body
  })),

  project("domains.verify", "Verify domain ownership.", "write", domain, (id, { name }) => ({
    method: "POST",
    path: "/v9/projects/" + id + "/domains/" + name + "/verify"
  })),

  project("domains.remove", "Remove a domain assignment.", "delete", domain, (id, { name }) => ({
    method: "DELETE",
    path: "/v9/projects/" + id + "/domains/" + name
  }))
]
