/**
 * The catalog's page registry: every page under `pages/`, its metadata and the sidebar groups they form.
 * @stability unstable
 * @since 0.0.1
 */
import { type ComponentType, lazy } from "react"

/**
 * The metadata each catalog page exports as `meta`. Navigation reads it without loading the page.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface PageMeta {
  readonly title: string
  /** Sidebar group inside its section. */
  readonly group: string
  readonly order?: number
  /** One line under the page title. */
  readonly lead?: string
  /** Libraries the page is built on, shown as chips. */
  readonly uses?: ReadonlyArray<string>
}

interface PageModule {
  readonly meta: PageMeta
  readonly default: ComponentType
}

/**
 * A top-level catalog section, and the folder under `pages/` that holds its pages.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Section = "brand" | "foundations" | "components"

/**
 * A catalog page: its section, its URL slug, its metadata and the lazily loaded page component.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface DocPage {
  readonly section: Section
  readonly slug: string
  readonly meta: PageMeta
  readonly Component: ComponentType
  /** Fetches the page's chunk, the one `Component` renders, so a route can wait for it before it shows. */
  readonly load: () => Promise<unknown>
}

const modules = import.meta.glob<PageModule>("./pages/*/*.tsx")
const metadata = import.meta.glob<PageMeta>("./pages/*/*.tsx", {
  eager: true,
  query: "?page-meta",
  import: "default"
})

/**
 * The catalog sections in sidebar order, with their labels.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const SECTIONS: ReadonlyArray<{ readonly id: Section; readonly label: string }> = [
  { id: "brand", label: "Brand" },
  { id: "foundations", label: "Foundations" },
  { id: "components", label: "Components" }
]

const GROUP_ORDER = [
  "Logo",
  "Basics",
  "Motion",
  "Actions",
  "Forms",
  "Overlays",
  "Menus",
  "Navigation",
  "Display",
  "Feedback",
  "Layout",
  "Data"
]

// A folder under pages/ that is not a section would be counted on Home but missing from the sidebar.
function sectionOf(name: string, path: string): Section {
  const section = SECTIONS.find((entry) => entry.id === name)
  if (!section) throw new Error(path + " is not under a catalog section folder")

  return section.id
}

function metaOf(path: string): PageMeta {
  const meta = metadata[path]
  if (!meta) throw new Error("Missing catalog metadata in " + path)

  return meta
}

/**
 * Every catalog page, sorted by section, sidebar group, `order` and title. A page outside a section folder throws
 * at load.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const PAGES: ReadonlyArray<DocPage> = Object.entries(modules)
  .map(([path, module]) => {
    const [, section = "", file = ""] = /\.\/pages\/([^/]+)\/([^/]+)\.tsx$/.exec(path) ?? []

    return {
      section: sectionOf(section, path),
      slug: file,
      meta: metaOf(path),
      Component: lazy(module),
      load: module
    }
  })
  .toSorted(
    (a, b) =>
      sectionRank(a.section) - sectionRank(b.section) ||
      groupRank(a.meta.group) - groupRank(b.meta.group) ||
      (a.meta.order ?? 100) - (b.meta.order ?? 100) ||
      a.meta.title.localeCompare(b.meta.title)
  )

function sectionRank(section: Section): number {
  return SECTIONS.findIndex((entry) => entry.id === section)
}

function groupRank(group: string): number {
  const index = GROUP_ORDER.indexOf(group)

  return index === -1 ? GROUP_ORDER.length : index
}

/**
 * Finds the page at a section and slug, or `undefined` when there is none.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export function findPage(section: string, slug: string): DocPage | undefined {
  return PAGES.find((page) => page.section === section && page.slug === slug)
}

/**
 * The pages of a section, grouped by their sidebar group in catalog order.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export function groupsOf(
  section: Section
): ReadonlyArray<{ readonly group: string; readonly pages: ReadonlyArray<DocPage> }> {
  const groups = new Map<string, Array<DocPage>>()
  for (const page of PAGES) {
    if (page.section !== section) {
      continue
    }
    const list = groups.get(page.meta.group) ?? []
    list.push(page)
    groups.set(page.meta.group, list)
  }

  return [...groups].map(([group, pages]) => ({ group, pages }))
}
