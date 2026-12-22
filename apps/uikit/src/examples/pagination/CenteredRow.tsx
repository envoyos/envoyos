/**
 * Pagination example: pagination keeps its full width inside a shrink-to-fit, centered parent.
 * @stability unstable
 * @since 0.0.1
 */
import { Pagination } from "@envoyos/ui/pagination"

/**
 * Pagination keeps its full width inside a shrink-to-fit, centered parent.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function CenteredRow() {
  return (
    <div className="inline-flex justify-center">
      <Pagination pageCount={12} defaultPage={6} />
    </div>
  )
}
