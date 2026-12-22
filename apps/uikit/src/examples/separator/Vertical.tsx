/**
 * Separator example: vertical rules between links in a row.
 * @stability unstable
 * @since 0.0.1
 */
import { BookOpenIcon, CodeXmlIcon, HistoryIcon } from "@envoyos/ui/icons"
import { Separator } from "@envoyos/ui/separator"

/**
 * Vertical rules between links in a row.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Vertical() {
  return (
    <nav aria-label="Resources" className="flex h-6 items-center gap-4 text-sm">
      <a href="#docs" className="flex items-center gap-1.5 text-fg-muted hover:text-fg focus-ring">
        <BookOpenIcon aria-hidden="true" className="size-4" />
        Docs
      </a>
      <Separator orientation="vertical" />
      <a href="#source" className="flex items-center gap-1.5 text-fg-muted hover:text-fg focus-ring">
        <CodeXmlIcon aria-hidden="true" className="size-4" />
        Source
      </a>
      <Separator orientation="vertical" />
      <a href="#changelog" className="flex items-center gap-1.5 text-fg-muted hover:text-fg focus-ring">
        <HistoryIcon aria-hidden="true" className="size-4" />
        Changelog
      </a>
    </nav>
  )
}
