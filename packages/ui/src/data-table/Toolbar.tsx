/**
 * The row above a DataTable: search, the row count, the caller's controls and the columns menu.
 *
 * @stability unstable
 * @since 0.0.1
 */
import type { ReactNode, RefObject } from "react"

import { TextMorph } from "torph/react"

import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuTrigger
} from "../dropdown-menu.tsx"
import { useFormat } from "../format-provider.tsx"
import { Columns3Icon } from "../icons.tsx"
import { Kbd } from "../kbd.tsx"
import { useUiLabels } from "../labels.tsx"
import { SearchField } from "../search-field.tsx"
import { Spinner } from "../spinner.tsx"

/**
 * A column the columns menu can show or hide.
 * @internal
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface ToolbarColumn {
  readonly id: string
  readonly label: string
  readonly visible: boolean
}

/**
 * Search field, row count, caller controls and the columns menu. The search field and count render only when
 * `searchable` is set, and the columns menu only when `hideable` has entries.
 * @internal
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function Toolbar({
  search,
  searchable,
  searchPlaceholder,
  query,
  onQuery,
  pending,
  filteredCount,
  toolbar,
  hideable,
  onColumnToggle
}: {
  readonly search: RefObject<HTMLInputElement | null>
  readonly searchable: boolean
  readonly searchPlaceholder: string | undefined
  readonly query: string
  readonly onQuery: (value: string) => void
  /** The search is still waiting for its debounce. */
  readonly pending: boolean
  readonly filteredCount: number
  readonly toolbar: ReactNode
  readonly hideable: ReadonlyArray<ToolbarColumn>
  readonly onColumnToggle: (checked: boolean, details: { readonly value: string }) => void
}) {
  const labels = useUiLabels()
  const format = useFormat()
  const placeholder = searchPlaceholder ?? labels.search ?? "Search"

  return (
    <div className="flex flex-wrap items-center gap-2">
      {searchable ?
        (
          <>
            <SearchField
              ref={search}
              value={query}
              onValueChange={onQuery}
              placeholder={placeholder}
              aria-label={placeholder}
              className="min-w-0 basis-full @min-[640px]/grid:flex-1 @min-[640px]/grid:max-w-[320px]"
              leading={pending ? <Spinner size={16} /> : null}
              trailing={<Kbd size="sm" variant="soft">/</Kbd>}
            />
            <span className="px-1 text-sm text-fg-muted tabular">
              <TextMorph>
                {labels.rowCount?.(filteredCount) ??
                  format.number(filteredCount) + (filteredCount === 1 ? " row" : " rows")}
              </TextMorph>
            </span>
          </>
        ) :
        null}
      <div className="ml-auto flex min-w-0 flex-wrap items-center justify-end gap-2">
        {toolbar}
        {hideable.length > 0 ?
          (
            <DropdownMenu onCheckedChange={onColumnToggle}>
              <DropdownMenuTrigger variant="secondary" size="sm">
                <Columns3Icon aria-hidden="true" />
                {labels.columns ?? "Columns"}
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuGroup>
                  <DropdownMenuLabel>{labels.showColumns ?? "Show columns"}</DropdownMenuLabel>
                  {hideable.map((column) => (
                    <DropdownMenuCheckboxItem
                      indicator="start"
                      key={column.id}
                      value={column.id}
                      checked={column.visible}
                    >
                      {column.label}
                    </DropdownMenuCheckboxItem>
                  ))}
                </DropdownMenuGroup>
              </DropdownMenuContent>
            </DropdownMenu>
          ) :
          null}
      </div>
    </div>
  )
}
