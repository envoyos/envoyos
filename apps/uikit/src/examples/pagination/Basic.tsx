/**
 * Pagination example: page links around the current page, with ellipses for the rest.
 * @stability unstable
 * @since 0.0.1
 */
import { Pagination } from "@envoyos/ui/pagination"

/**
 * Page links around the current page, with ellipses for the rest.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Basic() {
  return <Pagination pageCount={12} defaultPage={4} />
}
