/**
 * Use the same device identity in the list and its detail page.
 * @stability unstable
 * @since 0.0.1
 */
import { BotIcon, LaptopIcon, PlugIcon, PuzzleIcon, ServerIcon, TerminalIcon } from "@envoyos/ui/icons"

/**
 * The icon for a device kind. Unknown kinds show a laptop.
 * @internal
 */
export function DeviceMark({ kind }: { kind: unknown }) {
  const Icon = kind === "worker"
    ? ServerIcon
    : kind === "terminal"
    ? TerminalIcon
    : kind === "service"
    ? PlugIcon
    : kind === "agent"
    ? BotIcon
    : kind === "app"
    ? PuzzleIcon
    : LaptopIcon

  return (
    <span className="grid size-10 shrink-0 place-items-center rounded-xl border border-hairline bg-panel text-accent shadow-sm">
      <Icon size={21} />
    </span>
  )
}

/**
 * A device's mark before its heading.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function DeviceKind({ row }: { row: { readonly kind?: unknown } }) {
  return <DeviceMark kind={row.kind} />
}
