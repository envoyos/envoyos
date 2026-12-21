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
import { SlidersHorizontalIcon, X } from "@envoyos/ui/icons"
import { useEffect, useState } from "react"

import { dimensions, usageLabel } from "../model/spend.ts"

/**
 * The label for each usage dimension.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const groups = { app: "Application", role: "Role", provider: "Provider", model: "Model", agent: "Agent" }

/** @internal */
export function UsageFilters({ rows, names, filters, change }: {
  rows: ReadonlyArray<{ readonly [Key in typeof dimensions[number]]?: string | null }>
  names: ReadonlyMap<string, string>
  filters: Record<string, string | null | undefined>
  change: (key: string, value: string) => void
}) {
  const [narrow] = useState(() => matchMedia("(max-width: 639px)"))
  const [compact, setCompact] = useState(narrow.matches)

  useEffect(() => {
    const update = () => setCompact(narrow.matches)
    narrow.addEventListener("change", update)
    return () => narrow.removeEventListener("change", update)
  }, [narrow])

  const label = (key: string, value: string) => key === "app" ? names.get(value) ?? value : usageLabel(key, value)

  return (
    <>
      {dimensions.map((key) => {
        const value = filters[key]
        if (!value) return null
        const name = label(key, value)
        return (
          <Button
            key={key}
            size="sm"
            variant="secondary"
            className="max-w-52"
            aria-label={"Remove " + groups[key].toLowerCase() + " filter, " + name}
            onClick={() => change(key, "")}
          >
            <span className="truncate">{name}</span>
            <X />
          </Button>
        )
      })}
      <DropdownMenu presentation={compact ? "sheet" : "auto"}>
        <DropdownMenuTrigger size="sm" disabled={!rows.some((row) => dimensions.some((key) => row[key]))}>
          <SlidersHorizontalIcon />Filters
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-40">
          {dimensions.map((key) => {
            const options = new Set(rows.flatMap((row) => row[key] ? [row[key]] : []))
            if (!options.size) return null
            return (
              <DropdownMenuSub key={key}>
                <DropdownMenuSubTrigger>{groups[key]}</DropdownMenuSubTrigger>
                <DropdownMenuSubContent className="min-w-44 data-[presentation=popover]:max-w-72">
                  <DropdownMenuRadioGroup
                    aria-label={groups[key]}
                    value={filters[key] ?? ""}
                    onValueChange={(value) => change(key, value ?? "")}
                  >
                    <DropdownMenuRadioItem value="" closeOnSelect>
                      {"All " + groups[key].toLowerCase() + "s"}
                    </DropdownMenuRadioItem>
                    {[...options].map((value) => (
                      <DropdownMenuRadioItem key={value} value={value} closeOnSelect>
                        <span className="truncate">{label(key, value)}</span>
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
