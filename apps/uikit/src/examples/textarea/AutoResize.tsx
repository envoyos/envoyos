/**
 * Textarea example: a textarea that grows with its text.
 * @stability unstable
 * @since 0.0.1
 */
import { Textarea } from "@envoyos/ui/textarea"

const NOTES = [
  "Added dark mode to the settings page.",
  "Fixed the sidebar flicker on first load.",
  "Updated the billing copy."
].join("\n")

/**
 * A textarea that grows with its text.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function AutoResize() {
  return <Textarea className="max-w-96" aria-label="Release notes" defaultValue={NOTES} />
}
