/**
 * Issues, comments and pull requests in a single bound repository.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Schema } from "effect"

import { title } from "../Contract.ts"
import { collection, number, page, repository } from "./Adapter.ts"

const state = Schema.Literals(["open", "closed"])

const filters = Schema.Struct({ ...page.fields, state: Schema.optionalKey(Schema.Literals(["open", "closed", "all"])) })

const issue = Schema.Struct({ number })

const body = Schema.NonEmptyString.check(Schema.isMaxLength(65536))

/**
 * Issue and pull request operations. Merging requires the reviewed head SHA.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const collaboration = [
  repository(
    "issues.list",
    "List issues and pull requests.",
    "Issues: Read",
    "read",
    filters,
    (query) => ({ path: "/issues", query }),
    collection
  ),

  repository("issues.get", "Inspect a single issue.", "Issues: Read", "read", issue, ({ number }) => ({
    path: "/issues/" + number
  })),

  repository(
    "issues.create",
    "Open an issue.",
    "Issues: Write",
    "publish",
    Schema.Struct({ title, body: Schema.optionalKey(body) }),
    (body) => ({ method: "POST", path: "/issues", body })
  ),

  repository(
    "issues.state",
    "Close or reopen an issue.",
    "Issues: Write",
    "write",
    Schema.Struct({ number, state }),
    ({ number, state }) => ({ method: "PATCH", path: "/issues/" + number, body: { state } })
  ),

  repository(
    "comments.list",
    "Read issue or pull request comments.",
    "Issues: Read",
    "read",
    Schema.Struct({ number, ...page.fields }),
    ({ number, ...query }) => ({ path: "/issues/" + number + "/comments", query }),
    collection
  ),

  repository(
    "comments.create",
    "Post an issue or pull request comment.",
    "Issues: Write",
    "publish",
    Schema.Struct({ number, body }),
    ({ number, body }) => ({ method: "POST", path: "/issues/" + number + "/comments", body: { body } })
  ),

  repository(
    "pulls.list",
    "List pull requests.",
    "Pull requests: Read",
    "read",
    filters,
    (query) => ({ path: "/pulls", query }),
    collection
  ),

  repository("pulls.get", "Inspect pull request details.", "Pull requests: Read", "read", issue, ({ number }) => ({
    path: "/pulls/" + number
  })),

  repository(
    "pulls.files",
    "Inspect changed files and patches.",
    "Pull requests: Read",
    "read",
    Schema.Struct({ number, ...page.fields }),
    ({ number, ...query }) => ({ path: "/pulls/" + number + "/files", query }),
    collection
  ),

  repository(
    "pulls.reviews",
    "Read pull request reviews.",
    "Pull requests: Read",
    "read",
    Schema.Struct({ number, ...page.fields }),
    ({ number, ...query }) => ({ path: "/pulls/" + number + "/reviews", query }),
    collection
  ),

  repository(
    "pulls.create",
    "Open a pull request between branches.",
    "Pull requests: Write",
    "publish",
    Schema.Struct({
      title,
      head: title,
      base: title,
      body: Schema.optionalKey(body),
      draft: Schema.optionalKey(Schema.Boolean)
    }),
    (body) => ({ method: "POST", path: "/pulls", body })
  ),

  repository(
    "pulls.merge",
    "Merge only the reviewed head revision.",
    "Contents: Write",
    "publish",
    Schema.Struct({
      number,
      sha: Schema.String.check(Schema.isPattern(/^[a-f0-9]{40}$/)),
      merge_method: Schema.Literals(["merge", "squash", "rebase"])
    }),
    ({ number, ...body }) => ({ method: "PUT", path: "/pulls/" + number + "/merge", body }),
    Schema.Struct({ merged: Schema.Literal(true) })
  )
]
