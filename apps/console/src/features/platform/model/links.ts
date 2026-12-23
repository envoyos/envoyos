/**
 * The grants app links depend on.
 * @stability unstable
 * @since 0.0.1
 */
import type { AppLink } from "@envoyos/api/Installations"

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
