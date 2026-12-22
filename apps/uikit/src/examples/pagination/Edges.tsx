/**
 * Pagination example: the last of many pages, and a single page.
 * @stability unstable
 * @since 0.0.1
 */
import { Pagination } from "@envoyos/ui/pagination"

/**
 * The last of many pages, and a single page.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Edges() {
  return (
    <div className="flex flex-col items-center gap-4">
      <Pagination pageCount={240} defaultPage={240} />
      <Pagination pageCount={1} />
    </div>
  )
}
