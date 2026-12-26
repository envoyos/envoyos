/**
 * What each catalog app declares it uses from other apps. Uses name catalog slugs, so the catalog, a review, an
 * install and the app page agree on the same rows.
 * @stability unstable
 * @since 0.0.1
 */
import type { ReviewedUse } from "@envoyos/protocol/Agent"

/**
 * One use a catalog app's release declares, with the provider's operation title and risk where it has one.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type DeclaredUse = Omit<typeof ReviewedUse.Type, "providerName" | "selected" | "available" | "mode">

/**
 * What each catalog app uses from other apps. Tide needs Drive and may search Photos. Journal needs Tide's people,
 * receives Tide's person updates and may log meals in Recipes, which asks the owner on every call.
 * @stability unstable
 * @category fixtures
 * @since 0.0.1
 */
export const usesOf: Readonly<Record<string, ReadonlyArray<DeclaredUse>>> = {
  tide: [
    {
      provider: "drive",
      kind: "operation",
      name: "save_file",
      version: 1,
      purpose: "Attach exported reports to Drive",
      required: true,
      title: "Save a file",
      risk: "write"
    },
    { provider: "photos", kind: "search", name: "album", version: 0, purpose: "Find albums of people", required: false }
  ],
  journal: [
    {
      provider: "tide",
      kind: "operation",
      name: "find_person",
      version: 1,
      purpose: "Link entries to people",
      required: true,
      title: "Find a person",
      risk: "read"
    },
    {
      provider: "tide",
      kind: "events",
      name: "person.updated",
      version: 1,
      purpose: "Update entries when a person changes",
      required: true
    },
    {
      provider: "recipes",
      kind: "operation",
      name: "add_meal",
      version: 1,
      purpose: "Log meals from entries",
      required: false,
      title: "Add a meal",
      risk: "write",
      approval: "always"
    }
  ]
}
