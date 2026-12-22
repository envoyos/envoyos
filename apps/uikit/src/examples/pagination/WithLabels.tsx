/**
 * Pagination example: Previous and Next written out beside the arrows.
 * @stability unstable
 * @since 0.0.1
 */
import { Pagination } from "@envoyos/ui/pagination"

/**
 * Previous and Next written out beside the arrows.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function WithLabels() {
  return <Pagination pageCount={5} labels />
}
