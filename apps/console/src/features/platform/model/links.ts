/**
 * The grants app links depend on.
 * @stability unstable
 * @since 0.0.1
 */
import type { AppLink } from "@envoyos/api/Installations"

import { humanize } from "../../../lib/humanize.ts"

/**
 * The grant a caller needs for each kind of link, as Core's `Uses.capabilities` names it. Without it, every link of
 * that kind stops.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const linkGrants: Record<typeof AppLink.Type["kind"], string> = {
  operation: "apps.call",
  events: "events.subscribe",
  search: "search.query",
  references: "references.resolve",
  files: "storage.objects.write"
}

/**
 * The allowed links an app uses that stop once it holds only `grants`.
 *
 * ```ts
 * import { stoppedLinks } from "./features/platform/model/links.ts"
 *
 * stoppedLinks(links.uses, ["storage.objects.read"]) // every allowed operation and event link
 * ```
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const stoppedLinks = <L extends Pick<typeof AppLink.Type, "kind" | "status">>(
  uses: ReadonlyArray<L>,
  grants: ReadonlyArray<string>
) => uses.filter((link) => link.status === "granted" && !grants.includes(linkGrants[link.kind]))

/**
 * What a link names, in words: the operation's own title or the event. The version shows only when it tells two apart.
 * @stability unstable
 * @category formatting
 * @since 0.0.1
 */
export function linkName(link: Pick<typeof AppLink.Type, "name" | "version" | "title">) {
  return (link.title ?? humanize(link.name)) + (link.version > 1 ? " (version " + link.version + ")" : "")
}

/**
 * What a link lets an app do in `provider`, such as "Save a file in Drive".
 * @stability unstable
 * @category formatting
 * @since 0.0.1
 */
export function linkPhrase(
  link: Pick<typeof AppLink.Type, "kind" | "name" | "version" | "title">,
  provider: string
) {
  switch (link.kind) {
    case "operation":
      return linkName(link) + " in " + provider
    case "events":
      return "Hear about “" + linkName(link).toLowerCase() + "” from " + provider
    case "search":
      return "Search " + provider
    case "references":
      return "Show titles from " + provider
    case "files":
      return "Receive files from " + provider
  }
}

/**
 * What a link may do to the provider's data, and whether the provider asks the owner on every call.
 * @stability unstable
 * @category formatting
 * @since 0.0.1
 */
export function linkTerms(link: { readonly risk?: "read" | "write"; readonly approval?: "always" }) {
  return [
    link.risk === "write" ? "Changes data" : link.risk === "read" ? "Reads data" : undefined,
    link.approval === "always" ? "Asks you each time" : undefined
  ].filter((term) => term !== undefined).join(". ")
}
