import { cn } from "@envoyos/tide-ui/lib/cn"
import { ArrowRightIcon } from "lucide-react"
import { useCallback, useEffect, useState } from "react"
import { SETTINGS_SECTIONS } from "../../../features/settings/model/sections.ts"
import type { PreviewStore } from "../../store.ts"
import { Group, usePreview } from "../controls.tsx"

interface Page {
  readonly label: string
  readonly path: string
}

const GROUPS: ReadonlyArray<{ readonly title: string; readonly pages: ReadonlyArray<Page> }> = [
  {
    title: "Every day",
    pages: [
      { label: "Home", path: "/home" },
      { label: "Suggestions", path: "/suggestions" },
      { label: "Suggestions: replies only", path: "/suggestions?show=replies" },
      { label: "Suggestions: threads", path: "/suggestions?show=threads" },
      { label: "Suggestions: articles", path: "/suggestions?show=articles" },
      { label: "Calendar: week", path: "/calendar" },
      { label: "Calendar: day", path: "/calendar?view=day" },
      { label: "Calendar: agenda", path: "/calendar?view=agenda" }
    ]
  },
  {
    title: "Your X",
    pages: [
      { label: "Activity", path: "/activity" },
      { label: "Library", path: "/library" },
      { label: "Saved posts", path: "/library/saved" },
      { label: "People", path: "/people" },
      { label: "Growth overview", path: "/growth" },
      { label: "Growth: experiments", path: "/growth/experiments" },
      { label: "Growth: health", path: "/growth/health" },
      { label: "Growth: posts", path: "/growth/posts" },
      { label: "Growth: what works", path: "/growth/what-works" },
      { label: "Growth: audience", path: "/growth/audience" },
      { label: "Growth: niche", path: "/growth/niche" },
      { label: "Ask tide", path: "/asks" }
    ]
  },
  {
    title: "Settings",
    pages: SETTINGS_SECTIONS.map(({ label, to }) => ({ label, path: to }))
  }
]

interface Router {
  readonly navigate: (options: { readonly href: string }) => Promise<void>
}

// TanStack Router keeps its instance on `window` in the browser; navigating through it keeps what the page holds,
// which a reload would read again. A full load stays the fallback.
const navigate = (href: string): Promise<void> => {
  const router = (window as { __TSR_ROUTER__?: Router }).__TSR_ROUTER__
  if (router !== undefined) return router.navigate({ href })
  window.location.assign(href)
  return Promise.resolve()
}

const hereNow = () => window.location.pathname + window.location.search

function PageRow(
  { current, onGone, page, store }: Readonly<{
    page: Page
    current: boolean
    store: PreviewStore
    onGone: (path: string) => void
  }>
) {
  const go = useCallback(() => {
    if (store.settings.live === "signedOut") store.set("live", "connected")
    void navigate(page.path).then(() => onGone(page.path))
  }, [page, store, onGone])

  return (
    <button
      type="button"
      aria-current={current ? "page" : undefined}
      onClick={go}
      className={cn(
        "group flex cursor-pointer items-center justify-between gap-2 rounded-sm px-2.5 py-1.5 text-left text-[13px] font-medium transition-colors focus-ring",
        current ? "bg-accent-50 text-accent" : "hover:bg-hover"
      )}
    >
      <span className="truncate">{page.label}</span>
      <span className="flex items-center gap-1.5 text-[12px] text-fg-subtle">
        <ArrowRightIcon className="size-3.5 group-hover:text-fg" aria-hidden />
      </span>
    </button>
  )
}

export function PagesSection() {
  const store = usePreview()
  const [here, setHere] = useState(hereNow)

  useEffect(() => {
    const look = () => setHere(hereNow())
    window.addEventListener("popstate", look)
    return () => window.removeEventListener("popstate", look)
  }, [])

  return GROUPS.map((group) => (
    <Group key={group.title} title={group.title}>
      <div className="grid gap-0.5">
        {group.pages.map((page) => (
          <PageRow key={page.path} page={page} current={here === page.path} store={store} onGone={setHere} />
        ))}
      </div>
    </Group>
  ))
}
