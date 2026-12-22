/**
 * Input example: a plain text input.
 * @stability unstable
 * @since 0.0.1
 */
import { Input } from "@envoyos/ui/input"

/**
 * A plain text input.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Default() {
  return <Input placeholder="Project name" aria-label="Project name" className="max-w-80" />
}
