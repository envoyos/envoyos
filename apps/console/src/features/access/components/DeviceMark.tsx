/**
 * The icon of a paired client, by what kind of client it is.
 * @stability unstable
 * @since 0.0.1
 */
import { BotIcon, GlobeIcon, LaptopIcon, PlugIcon, PuzzleIcon, ServerIcon, TerminalIcon } from "@envoyos/ui/icons"

const icons = new Map<unknown, typeof LaptopIcon>([
  ["worker", ServerIcon],
  ["terminal", TerminalIcon],
  ["service", PlugIcon],
  ["agent", BotIcon],
  ["app", PuzzleIcon],
  ["browser", GlobeIcon]
])

/**
 * Draws the client's kind, or a laptop for a kind without its own icon.
 * @internal
 */
export function DeviceIcon({ kind }: { kind: unknown }) {
  const Icon = icons.get(kind) ?? LaptopIcon

  return <Icon size={16} />
}

/**
 * The device mark in a record header, read from the row's own `kind`.
 * @internal
 */
export function DeviceKind({ row }: { row: { readonly kind?: unknown } }) {
  return (
    <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-field text-icon">
      <DeviceIcon kind={row.kind} />
    </span>
  )
}
