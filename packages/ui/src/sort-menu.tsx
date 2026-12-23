/**
 * A quiet button that shows and changes how a list is ordered.
 * @stability unstable
 * @since 0.0.1
 */
import { useCallback } from "react"

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger
} from "./dropdown-menu.tsx"
import { ArrowDownUpIcon } from "./icons.tsx"
import { useUiLabels } from "./labels.tsx"

/**
 * Props for `SortMenu`.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export interface SortMenuProps<A extends string> {
  /** The orders offered, with their labels, in the menu's order. */
  readonly options: ReadonlyArray<{ readonly value: A; readonly label: string }>
  readonly value: A
  readonly onValueChange: (value: A) => void
  /** What is sorted, for the trigger's name: "Sort suggestions". */
  readonly label?: string
  readonly className?: string
}

/**
 * How a list is ordered: a small quiet button with the sort icon and the order in use, opening a menu of the orders
 * with the one in use checked.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function SortMenu<A extends string>(
  { options, value, onValueChange, label: ownLabel, className }: SortMenuProps<A>
) {
  const labels = useUiLabels()
  const label = ownLabel ?? labels.sort ?? "Sort"
  const change = useCallback((next: unknown) => {
    const picked = options.find((option) => option.value === next)
    if (picked !== undefined) onValueChange(picked.value)
  }, [onValueChange, options])
  const current = options.find((option) => option.value === value)?.label ?? value

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        variant="ghost"
        size="sm"
        aria-label={`${label}: ${current}`}
        {...(className === undefined ? {} : { className })}
      >
        <ArrowDownUpIcon aria-hidden="true" className="text-icon" />
        <span className="text-[13px] font-medium text-fg-muted">{current}</span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-[220px]">
        <DropdownMenuGroup>
          <DropdownMenuLabel>{label}</DropdownMenuLabel>
          <DropdownMenuRadioGroup value={value} onValueChange={change}>
            {options.map((option) => (
              <DropdownMenuRadioItem key={option.value} value={option.value} closeOnSelect>
                {option.label}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
