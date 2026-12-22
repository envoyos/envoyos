/**
 * Kbd example: single keys and combinations of keys.
 * @stability unstable
 * @since 0.0.1
 */
import { Kbd, KbdGroup } from "@envoyos/ui/kbd"

/**
 * Single keys and combinations of keys.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Combinations() {
  return (
    <>
      <KbdGroup>
        <Kbd>Shift</Kbd>
        <Kbd>Enter</Kbd>
      </KbdGroup>
      <KbdGroup>
        <Kbd>↑</Kbd>
        <Kbd>↓</Kbd>
      </KbdGroup>
      <Kbd>Esc</Kbd>
      <Kbd>/</Kbd>
    </>
  )
}
