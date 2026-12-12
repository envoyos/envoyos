import { cn } from "@envoyos/tide-ui/lib/cn"
import { Link } from "@tanstack/react-router"
import { BookmarkIcon, LibraryIcon } from "lucide-react"
import type { ReactNode } from "react"

const ITEM = cn(
  "inline-flex h-11 flex-1 items-center justify-center gap-2 border-b-2 border-transparent text-[15px] font-medium text-fg-muted",
  "hover:text-fg focus-ring aria-[current=page]:border-fg aria-[current=page]:font-bold aria-[current=page]:text-fg [&_svg]:size-4"
)
const EXACT = { exact: true, includeSearch: false } as const

/** The library's two lists: every post, and the ones the user saved. */
export function LibraryLayout({ children }: { readonly children: ReactNode }) {
  return (
    <div className="mx-auto flex w-full min-w-0 max-w-[720px] flex-1 flex-col border-divider pb-28 md:border-x md:pb-12">
      <h1 className="px-4 pt-4 pb-2 text-xl font-bold tracking-tight">Library</h1>
      <nav aria-label="Library" className="flex items-center border-b border-divider">
        <Link to="/library" activeOptions={EXACT} className={ITEM}>
          <LibraryIcon aria-hidden="true" />
          All posts
        </Link>
        <Link to="/library/saved" className={ITEM}>
          <BookmarkIcon aria-hidden="true" />
          Saved
        </Link>
      </nav>
      {children}
    </div>
  )
}
