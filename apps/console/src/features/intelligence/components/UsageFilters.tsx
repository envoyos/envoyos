/**
 * Filter AI usage by application, role, provider, model or agent.
 * @stability unstable
 * @since 0.0.1
 */
import { Button } from "@envoyos/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger
} from "@envoyos/ui/dropdown-menu"
import { FilterIcon, X } from "@envoyos/ui/icons"
import { useMediaQuery } from "@envoyos/ui/media-query"

import { dimensionLabels, dimensions } from "../model/spend.ts"

/**
 * The chips for active usage filters and the menu that picks a value for each dimension.
 * @internal
 */
export function UsageFilters({ rows, nameOf, filters, change }: {
  rows: ReadonlyArray<{ readonly [Key in typeof dimensions[number]]?: string | null }>
  nameOf: (dimension: typeof dimensions[number], id: string) => string
  filters: Record<string, string | null | undefined>
  change: (key: string, value: string) => void
}) {
  const compact = useMediaQuery("(max-width: 639px)")

  return (
    <>
      {dimensions.map((key) => {
        const value = filters[key]
        if (!value) return null

        const name = nameOf(key, value)

        return (
          <Button
            key={key}
            size="sm"
            variant="secondary"
            className="max-w-52"
            aria-label={"Remove " + dimensionLabels[key].toLowerCase() + " filter, " + name}
            onClick={() => change(key, "")}
          >
            <span className="truncate">{name}</span>
            <X />
          </Button>
        )
      })}
      <DropdownMenu presentation={compact ? "sheet" : "auto"}>
        <DropdownMenuTrigger size="sm" disabled={!rows.some((row) => dimensions.some((key) => row[key]))}>
          <FilterIcon />Filter
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-40">
          {dimensions.map((key) => {
            const options = new Set(rows.flatMap((row) => row[key] ? [row[key]] : []))
            if (!options.size) return null

            return (
              <DropdownMenuSub key={key}>
                <DropdownMenuSubTrigger>{dimensionLabels[key]}</DropdownMenuSubTrigger>
                <DropdownMenuSubContent className="min-w-44 data-[presentation=popover]:max-w-72">
                  <DropdownMenuRadioGroup
                    aria-label={dimensionLabels[key]}
                    value={filters[key] ?? ""}
                    onValueChange={(value) => change(key, value ?? "")}
                  >
                    <DropdownMenuRadioItem value="" closeOnSelect>
                      {"All " + dimensionLabels[key].toLowerCase() + "s"}
                    </DropdownMenuRadioItem>
                    {[...options].map((value) => (
                      <DropdownMenuRadioItem key={value} value={value} closeOnSelect>
                        <span className="truncate">{nameOf(key, value)}</span>
                      </DropdownMenuRadioItem>
                    ))}
                  </DropdownMenuRadioGroup>
                </DropdownMenuSubContent>
              </DropdownMenuSub>
            )
          })}
        </DropdownMenuContent>
      </DropdownMenu>
    </>
  )
}
