/**
 * The active URL drives both the primary tab and any narrower view selector.
 * @stability unstable
 * @since 0.0.1
 */
import { lazy, type RefObject, Suspense, useEffect, useLayoutEffect, useRef, useState } from "react"

import type { Screen } from "../../../providers/ScreenContext.tsx"
import { type Page, pageDefinitions } from "../model/pages.ts"
import { pageInfo, sectionOf, settingsPages } from "../model/sidebar.ts"

const ModelSetup = lazy(() =>
  import("../../intelligence/components/ModelSetup.tsx").then(({ ModelSetup }) => ({ default: ModelSetup }))
)

type Tab = readonly [label: string, href: string, active: boolean]

// Which ends of the strip hide tabs, so a narrow screen fades that edge as a cue that the strip scrolls. The kit's
// DataTable uses the same rule for its columns.
function useHiddenEdges(strip: RefObject<HTMLElement | null>) {
  const [edges, setEdges] = useState({ start: false, end: false })

  useEffect(() => {
    const element = strip.current
    if (!element) return undefined
    const measure = () => {
      const start = element.scrollLeft > 1
      const end = element.scrollLeft + element.clientWidth < element.scrollWidth - 1
      setEdges((current) => current.start === start && current.end === end ? current : { start, end })
    }
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    element.addEventListener("scroll", measure, { passive: true })
    return () => {
      observer.disconnect()
      element.removeEventListener("scroll", measure)
    }
  }, [strip])

  return edges
}

function Links({ label, tabs, compact = false }: {
  label: string
  tabs: ReadonlyArray<Tab>
  compact?: boolean
}) {
  const strip = useRef<HTMLElement>(null)
  const selected = tabs.find(([, , active]) => active)?.[0]
  const edges = useHiddenEdges(strip)
  useLayoutEffect(() => {
    strip.current?.querySelector("[aria-current]")?.scrollIntoView({ inline: "nearest", block: "nearest" })
  }, [selected])
  return (
    <nav
      ref={strip}
      aria-label={label}
      data-overflow-start={edges.start || undefined}
      data-overflow-end={edges.end || undefined}
      className={compact
        ? "flex w-fit gap-0.5 rounded-lg bg-field p-0.5 text-xs"
        : "flex shrink-0 items-center gap-1 overflow-x-auto whitespace-nowrap border-b border-hairline px-3 py-1.5 text-xs [scrollbar-width:thin] data-overflow-start:[--fade-l:32px] data-overflow-end:[--fade-r:32px] [mask-image:linear-gradient(to_right,transparent,#000_var(--fade-l,0px),#000_calc(100%-var(--fade-r,0px)),transparent)]"}
    >
      {tabs.map(([name, href, active]) => (
        <a
          key={name}
          href={href}
          aria-current={active ? "page" : undefined}
          className={"inline-flex h-7 items-center whitespace-nowrap px-2.5 font-medium text-fg-muted hover:bg-hover hover:text-fg active:bg-pressed aria-[current]:text-ink pointer-coarse:h-9 " +
            (compact
              ? "rounded-md aria-[current]:bg-panel aria-[current]:shadow-control"
              : "rounded-full aria-[current]:bg-selected")}
        >
          {name}
        </a>
      ))}
    </nav>
  )
}

// A view's own action beside its secondary tabs.
const viewActions: Partial<Record<Page, typeof ModelSetup>> = { models: ModelSetup }

/** @internal */
export function SectionTabs({ page, href, params }: {
  page: Page
  href: Screen["href"]
  params: URLSearchParams
}) {
  const [section, group] = sectionOf(page)
  if (settingsPages.has(page) || section === "Console") return null
  const link = (key: Page) => href(key, "", "")
  const folder = params.get("folder") ?? ""
  const main = pageDefinitions[page].tab ?? page
  const tabs: Array<Tab> = []
  for (const [key, name] of group) {
    const { tab, views } = pageDefinitions[key]
    if (tab) continue
    if (!views) {
      tabs.push([name, link(key), main === key])
      continue
    }
    const open = views.some(([, value]) => value === folder) ? folder : ""
    for (const [label, value] of views) {
      tabs.push([label, link(key) + (value && "&folder=" + value), key === page && open === value])
    }
  }
  const secondary = group.flatMap(([key]) => pageDefinitions[key].tab === main ? [key] : [])
  const Action = viewActions[page]

  return (
    <>
      <Links label={section === "Inbox" ? "Inbox views" : section + " pages"} tabs={tabs} />
      {!!secondary.length && (
        <div className="mx-3 mt-3 flex shrink-0 flex-wrap items-center justify-between gap-2 md:mx-[22px]">
          <Links
            label={pageInfo(main)[1] + " views"}
            compact
            tabs={[main, ...secondary].map((key): Tab => [
              key === main ? "All " + pageInfo(key)[1].toLowerCase() : pageInfo(key)[1],
              link(key),
              key === page
            ])}
          />
          {Action && (
            <Suspense fallback={null}>
              <Action />
            </Suspense>
          )}
        </div>
      )}
    </>
  )
}
