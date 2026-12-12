/**
 * Read repository metadata, commits, branches and release history.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Schema } from "effect"

import { empty, identifier, title } from "../Contract.ts"
import { collection, number, page, repository } from "./Adapter.ts"

const ref = Schema.NonEmptyString.check(Schema.isMaxLength(255))

/**
 * Code reads and approved draft releases on the bound repository.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const code = [
  repository("repository.get", "Inspect repository metadata.", "Metadata: Read", "read", empty, () => ({ path: "" })),

  repository(
    "branches.list",
    "List branches and protection status.",
    "Contents: Read",
    "read",
    page,
    (query) => ({ path: "/branches", query }),
    collection
  ),

  repository(
    "tags.list",
    "List version tags.",
    "Contents: Read",
    "read",
    page,
    (query) => ({ path: "/tags", query }),
    collection
  ),

  repository("languages.get", "Read the language breakdown.", "Metadata: Read", "read", empty, () => ({
    path: "/languages"
  })),

  repository(
    "readme.get",
    "Get the README and its encoded contents.",
    "Contents: Read",
    "read",
    Schema.Struct({ ref: Schema.optionalKey(ref) }),
    (query) => ({ path: "/readme", query })
  ),

  repository(
    "commits.list",
    "List commits by branch, author or file path.",
    "Contents: Read",
    "read",
    Schema.Struct({
      ...page.fields,
      sha: Schema.optionalKey(ref),
      author: Schema.optionalKey(title),
      path: Schema.optionalKey(title)
    }),
    (query) => ({ path: "/commits", query }),
    collection
  ),

  repository(
    "commits.get",
    "Inspect a commit and changed files.",
    "Contents: Read",
    "read",
    Schema.Struct({ ref: identifier }),
    ({ ref }) => ({ path: "/commits/" + ref })
  ),

  repository(
    "releases.list",
    "List releases.",
    "Contents: Read",
    "read",
    page,
    (query) => ({ path: "/releases", query }),
    collection
  ),

  repository("releases.latest", "Get the most recent published release.", "Contents: Read", "read", empty, () => ({
    path: "/releases/latest"
  })),

  repository(
    "releases.draft",
    "Create a draft release for a tag.",
    "Contents: Write",
    "write",
    Schema.Struct({
      tag_name: ref,
      name: title,
      body: Schema.String,
      target_commitish: Schema.optionalKey(ref)
    }),
    (input) => ({ method: "POST", path: "/releases", body: { ...input, draft: true } })
  ),

  repository(
    "releases.publish",
    "Publish a draft release.",
    "Contents: Write",
    "publish",
    Schema.Struct({ release: number }),
    ({ release }) => ({ method: "PATCH", path: "/releases/" + release, body: { draft: false } })
  )
]
