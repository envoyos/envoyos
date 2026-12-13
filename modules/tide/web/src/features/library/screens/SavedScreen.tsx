import type { SavedPost } from "@envoyos/tide-domain/library/PostCard"
import { Empty } from "@envoyos/tide-ui/empty"
import { LoadProblem } from "@envoyos/tide-ui/tide/load-problem"
import { BookmarkIcon, BrainIcon } from "lucide-react"
import { useState } from "react"
import { ChoiceSelect } from "../../../components/ChoiceSelect.tsx"
import { usePaged } from "../../../hooks/usePaged.ts"
import { appName } from "../../../lib/identity.ts"
import { savedPages } from "../atoms/library.ts"
import { LibraryLayout } from "../components/LibraryLayout.tsx"
import { PostResults, POSTS_LOADING } from "../components/PostResults.tsx"

const SOURCES = [["all", "All saved"], ["bookmarks", "X bookmarks"], ["memory", `${appName} memory`]] as const
const RIBBON = <BookmarkIcon />

const cardOf = (saved: SavedPost) => saved.card

// Why a saved post is here: bookmarked on X, kept in memory, or both.
const contextOf = (saved: SavedPost) => (
  <>
    {saved.bookmarkedBy.length > 0 ? <BookmarkIcon aria-hidden="true" /> : <BrainIcon aria-hidden="true" />}
    <span className="truncate">
      {saved.remembered > 0 ? saved.bookmarkedBy.length ? "Bookmarked and in memory" : "In memory" : "Bookmarked on X"}
    </span>
  </>
)

/** The posts the user saved: bookmarked on X, or remembered in tide. */
export function SavedScreen() {
  const list = usePaged(savedPages.pages, savedPages.page, "{}")

  const [source, setSource] = useState<typeof SOURCES[number][0]>("all")
  const shown = list.items?.filter((post) =>
    source === "all" || (source === "memory" ? post.remembered > 0 : post.bookmarkedBy.length > 0)
  )
  const body = list.failed ?
    <LoadProblem onRetry={list.retry}>Couldn't load your saved posts.</LoadProblem> :
    shown === undefined ?
    POSTS_LOADING :
    shown.length === 0 && list.more === "done" ?
    (
      <Empty
        icon={RIBBON}
        title={source === "all"
          ? "Nothing saved yet"
          : source === "memory"
          ? "No posts in memory"
          : "No bookmarks captured"}
        description={source === "memory"
          ? "Choose More like this on a post to keep it as an example."
          : "Open your bookmarks on X with the extension on."}
      />
    ) :
    <PostResults list={list} items={shown} cardOf={cardOf} contextOf={contextOf} label="Saved posts" />

  return (
    <LibraryLayout>
      <div className="flex items-center justify-between gap-2 border-b border-divider px-4 py-3">
        <h2 className="text-[15px] font-semibold">Saved posts</h2>
        <ChoiceSelect label="Saved source" choices={SOURCES} value={source} onChange={setSource} />
      </div>
      {body}
    </LibraryLayout>
  )
}
