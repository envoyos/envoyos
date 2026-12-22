/**
 * The same destinations drive navigation, keyboard search and deep links.
 * @stability unstable
 * @since 0.0.1
 */
import { accessPages } from "../../access/model/pages.ts"
import { activityPages } from "../../activity/model/pages.ts"
import { connectionsPages } from "../../connections/model/pages.ts"
import { dataPages } from "../../data/model/pages.ts"
import { executionPages } from "../../execution/model/pages.ts"
import { homePages } from "../../home/model/pages.ts"
import { intelligencePages } from "../../intelligence/model/pages.ts"
import { observabilityPages } from "../../observability/model/pages.ts"
import { platformPages } from "../../platform/model/pages.ts"
import { settingsPages as workspacePages } from "../../settings/model/pages.ts"
import { type PageDefinition, sections } from "./pageDefinition.ts"

// Insertion order is the order of pages inside each section.
const definitions = {
  ...homePages,
  ...activityPages,
  ...platformPages,
  ...executionPages,
  ...dataPages,
  ...intelligencePages,
  ...connectionsPages,
  ...observabilityPages,
  ...accessPages,
  ...workspacePages
}

/**
 * Registered console pages.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Page = keyof typeof definitions

/**
 * Every page's definition, by key.
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const pageDefinitions: { readonly [K in Page]: PageDefinition<Page> } = definitions

type Entry = readonly [Page, string, PageDefinition["icon"]]

const keys = Object.keys(definitions) as Array<Page>

/**
 * Routes grouped by the work they support.
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const groups = sections.map((section) =>
  [
    section,
    keys.filter((key) => pageDefinitions[key].section === section).map((key): Entry => [
      key,
      pageDefinitions[key].label,
      pageDefinitions[key].icon
    ])
  ] as const
)

/**
 * Flat list for the command palette.
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const pages = groups.flatMap(([, items]) => items)
