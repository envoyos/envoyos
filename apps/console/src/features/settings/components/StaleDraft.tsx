/**
 * The notice a draft shows once another settings revision was applied.
 * @stability unstable
 * @since 0.0.1
 */
import { Button } from "@envoyos/ui/button"

/**
 * Tells the owner that another settings revision was applied while they edited. `compare` rebases the draft onto
 * that revision and keeps the edited values.
 * @internal
 */
export function StaleDraft({ revision, compare }: { revision: number; compare: () => void }) {
  return (
    <p role="alert">
      Another change was applied. Your edited values are still here.
      <Button type="button" variant="secondary" onClick={compare}>Keep my values on revision {revision}</Button>
    </p>
  )
}
