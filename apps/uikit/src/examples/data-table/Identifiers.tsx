/**
 * Data table example: identifiers that copy on press, one of them also a link.
 * @stability unstable
 * @since 0.0.1
 */
import { Identifier } from "@envoyos/ui/identifier"

/**
 * Identifiers that copy on press, one of them also a link.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Identifiers() {
  return (
    <div className="flex flex-wrap gap-4">
      <Identifier value="run-8241" href="#invoices" />
      <Identifier value="notice-40" />
    </div>
  )
}
