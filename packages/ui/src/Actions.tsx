/**
 * Keyboard menus and settings for system surfaces.
 * @stability unstable
 * @since 0.0.1
 */
import { Menu, MenuContent, MenuItem, MenuTrigger } from "@ui-sdk/react/menu"
import { Switch, SwitchThumb } from "@ui-sdk/react/switch"
import { Tooltip, TooltipContent, TooltipTrigger } from "@ui-sdk/react/tooltip"
import { Effect } from "effect"
import { ChevronDown, Copy } from "lucide-react"
import { useState } from "react"

/**
 * Each action needs a stable, unique label within the menu.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function Actions({ label, items }: { label: string; items: ReadonlyArray<{ label: string; run: () => void }> }) {
  return (
    <Menu>
      <MenuTrigger>
        {label} <ChevronDown size={14} aria-hidden="true" />
      </MenuTrigger>
      <MenuContent className="menu" sideOffset={5}>
        {items.map((item) => <MenuItem value={item.label} key={item.label} onSelect={item.run}>{item.label}</MenuItem>)}
      </MenuContent>
    </Menu>
  )
}

/**
 * A controlled setting with a persistent visible label.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function Toggle(
  { label, checked, onChange }: { label: string; checked: boolean; onChange: (next: boolean) => void }
) {
  return (
    <label className="setting">
      {label}
      <Switch className="toggle" aria-label={label} checked={checked} onCheckedChange={onChange}>
        <SwitchThumb />
      </Switch>
    </label>
  )
}

/**
 * Keep the source selectable even when clipboard permission is denied.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function CopyValue({ value, label }: { value: string; label: string }) {
  const [message, setMessage] = useState("")

  return (
    <div className="copy-value">
      <code>{value}</code>
      <Tooltip>
        <TooltipTrigger
          aria-label={label}
          onClick={() =>
            Effect.tryPromise(() => navigator.clipboard.writeText(value)).pipe(
              Effect.match({
                onFailure: () => setMessage("Select the text to copy"),
                onSuccess: () => setMessage("Copied")
              }),
              Effect.runFork
            )}
        >
          <Copy aria-hidden="true" size={15} />
        </TooltipTrigger>
        <TooltipContent className="hint">{label}</TooltipContent>
      </Tooltip>
      <small aria-live="polite">{message}</small>
    </div>
  )
}
