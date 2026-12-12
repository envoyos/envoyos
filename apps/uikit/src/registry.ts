import { type ComponentType, lazy } from "react"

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

export type Section = "brand" | "foundations" | "components" | "product"

export interface DocPage {
  readonly section: Section
  readonly slug: string
  readonly meta: PageMeta
  readonly Component: ComponentType
}

const modules = import.meta.glob<PageModule>("./pages/*/*.tsx")
const metadata = import.meta.glob<PageMeta>("./pages/*/*.tsx", {
  eager: true,
  query: "?page-meta",
  import: "default"
})

export const SECTIONS: ReadonlyArray<{ readonly id: Section; readonly label: string }> = [
  { id: "brand", label: "Brand" },
  { id: "foundations", label: "Foundations" },
  { id: "components", label: "Components" },
  { id: "product", label: "Product" }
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
  "Data",
  "Overview",
  "Posts",
  "People",
  "Activity",
  "Home",
  "Suggestions",
  "Ask",
  "Memory",
  "Results",
  "Feed"
]

export const PAGES: ReadonlyArray<DocPage> = Object.entries(modules)
  .map(([path, module]) => {
    const [, section = "", file = ""] = /\.\/pages\/([^/]+)\/([^/]+)\.tsx$/.exec(path) ?? []
    return {
      section: section as Section,
      slug: file,
      meta: metadata[path]!,
      Component: lazy(module)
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

export function findPage(section: string, slug: string): DocPage | undefined {
  return PAGES.find((page) => page.section === section && page.slug === slug)
}

export function groupsOf(
  section: Section
): ReadonlyArray<{ group: string; pages: ReadonlyArray<DocPage> }> {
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
