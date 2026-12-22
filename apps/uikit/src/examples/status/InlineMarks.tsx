/**
 * Status example: the mark of every status kind on its own.
 * @stability unstable
 * @since 0.0.1
 */
import { statusKinds, StatusMark } from "@envoyos/ui/status"

/**
 * The mark of every status kind on its own.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function InlineMarks() {
  return statusKinds.map((kind) => (
    <span key={kind} title={kind}>
      <StatusMark kind={kind} />
    </span>
  ))
}
