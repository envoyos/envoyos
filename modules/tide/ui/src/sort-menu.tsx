import { useCallback } from "react"

import { ArrowDownUpIcon } from "lucide-react"

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger
} from "./dropdown-menu.tsx"

export interface SortMenuProps<A extends string> {
  /** The orders offered, with their labels, in the menu's order. */
  readonly orders: ReadonlyArray<readonly [A, string]>
  readonly value: A
  readonly onValueChange: (value: A) => void
  /** What is sorted, for the trigger's name: "Sort suggestions". */
  readonly label?: string
  readonly className?: string
}

/**
 * How a list is ordered: a small quiet button with the sort icon and the order in use, opening a menu of the orders
 * with the one in use checked.
 */
export function SortMenu<A extends string>(
  { orders, value, onValueChange, label = "Sort", className }: SortMenuProps<A>
) {
  const change = useCallback((next: unknown) => {
    const picked = orders.find(([order]) => order === next)
    if (picked !== undefined) onValueChange(picked[0])
  }, [onValueChange, orders])
  const current = orders.find(([order]) => order === value)?.[1] ?? value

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
            {orders.map(([order, words]) => (
              <DropdownMenuRadioItem key={order} value={order} closeOnSelect>{words}</DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
