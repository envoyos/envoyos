/**
 * Links between the pages of a cursor-paged list.
 * @stability unstable
 * @since 0.0.1
 */
import { useScreen } from "../../../hooks/useScreen.ts"
import type { Page } from "../../shell/model/pages.ts"

/**
 * "Next page" only when the server returned a cursor, and "Newest" once the owner left the first page.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function NextPage({ page, next }: { page: Page; next: string | null }) {
  const { href, view } = useScreen()
  if (!next && !view.before) return null

  return (
    <nav aria-label="Pages" className="flex gap-4 px-[22px] py-3 text-xs text-fg-muted">
      {view.before && <a className="hover:text-fg" href={href(page, "", "")}>Newest</a>}
      {next && <a className="hover:text-fg" href={href(page, "", next)}>Next page</a>}
    </nav>
  )
}
