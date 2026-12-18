/**
 * The active URL drives both the primary tab and any narrower view selector.
 * @stability unstable
 * @since 0.0.1
 */
import { lazy, Suspense, useLayoutEffect, useRef } from "react"

import type { Screen } from "../../../providers/ScreenContext.tsx"
import type { Page } from "../model/pages.ts"
import { pageInfo, sectionOf, settingsPages } from "../model/sidebar.ts"

const ModelSetup = lazy(() =>
  import("../../intelligence/components/ModelSetup.tsx").then(({ ModelSetup }) => ({ default: ModelSetup }))
)

type Tab = readonly [label: string, href: string, active: boolean]

function Links({ label, tabs, compact = false }: {
  label: string
  tabs: ReadonlyArray<Tab>
  compact?: boolean
}) {
  const strip = useRef<HTMLElement>(null)
  const selected = tabs.find(([, , active]) => active)?.[0]
  useLayoutEffect(() => {
    strip.current?.querySelector("[aria-current]")?.scrollIntoView({ inline: "nearest", block: "nearest" })
  }, [selected])
  return (
    <nav
      ref={strip}
      aria-label={label}
      className={compact
        ? "flex w-fit gap-0.5 rounded-lg bg-field p-0.5 text-xs"
        : "flex shrink-0 items-center gap-1 overflow-x-auto whitespace-nowrap border-b border-hairline px-3 py-1.5 text-xs [scrollbar-width:thin]"}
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

/** @internal */
export function SectionTabs({ page, href, params }: {
  page: Page
  href: Screen["href"]
  params: URLSearchParams
}) {
  const [section, group] = sectionOf(page)
  if (settingsPages.has(page) || section === "Console") return null
  const link = (key: Page) => href(key, "", "")
  const folder = params.get("folder")

  if (section === "Inbox") {
    const inbox = page === "inbox"
    return (
      <Links
        label="Inbox views"
        tabs={[
          ["All", link("inbox"), inbox && folder !== "unread" && folder !== "alerts"],
          ["Unread", link("inbox") + "&folder=unread", inbox && folder === "unread"],
          ["Approvals", link("approvals"), !inbox],
          ["Alerts", link("inbox") + "&folder=alerts", inbox && folder === "alerts"]
        ]}
      />
    )
  }

  const main = page === "ai-access" ? "models" : page === "agent-runs" ? "agents" : page
  const secondary: Array<Page> = main === "models"
    ? ["models", "ai-access"]
    : main === "agents"
    ? ["agents", "agent-runs"]
    : []
  const tabs: Array<Tab> = []
  for (const [key, name] of group) {
    if (key === "ai-access" || key === "agent-runs") continue
    tabs.push([name, link(key), main === key])
  }

  return (
    <>
      <Links label={section + " pages"} tabs={tabs} />
      {!!secondary.length && (
        <div className="mx-3 mt-3 flex shrink-0 flex-wrap items-center justify-between gap-2 md:mx-[22px]">
          <Links
            label={pageInfo(main)[1] + " views"}
            compact
            tabs={secondary.map((key): Tab => [
              key === main ? "All " + pageInfo(key)[1].toLowerCase() : pageInfo(key)[1],
              link(key),
              page === key
            ])}
          />
          {page === "models" && (
            <Suspense fallback={null}>
              <ModelSetup />
            </Suspense>
          )}
        </div>
      )}
    </>
  )
}
