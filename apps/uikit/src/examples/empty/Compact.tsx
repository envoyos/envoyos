/**
 * Empty example: a compact empty state for a search with no matches.
 * @stability unstable
 * @since 0.0.1
 */
import { useState } from "react"

import { Button } from "@envoyos/ui/button"
import { Empty } from "@envoyos/ui/empty"
import { FileTextIcon, SearchIcon } from "@envoyos/ui/icons"
import { InputGroup, InputGroupInput, InputIcon } from "@envoyos/ui/input"
import { InputClear } from "@envoyos/ui/search-field"

const FILES = [
  "Annual report 2025.pdf",
  "Board deck, March.key",
  "Customer interviews.docx",
  "Hiring plan.xlsx",
  "Roadmap.md"
] as const

/**
 * A compact empty state for a search with no matches.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Compact() {
  const [query, setQuery] = useState("quarterly report")

  const matches = FILES.filter((file) => file.toLowerCase().includes(query.trim().toLowerCase()))

  return (
    <div className="flex w-full max-w-[440px] flex-col gap-3">
      <InputGroup>
        <InputIcon>
          <SearchIcon aria-hidden="true" />
        </InputIcon>
        <InputGroupInput value={query} onValueChange={setQuery} placeholder="Search files" aria-label="Search files" />
        {query ? <InputClear /> : null}
      </InputGroup>
      {matches.length === 0 ?
        (
          <Empty
            title="No matches"
            description={`Nothing matches “${query.trim()}”. Try a different name or a shorter phrase.`}
            actions={
              <Button variant="secondary" onClick={() => setQuery("")}>
                Clear search
              </Button>
            }
            className="w-full rounded-lg bg-bg-2 py-8 shadow-hairline"
          />
        ) :
        (
          <ul className="overflow-hidden rounded-lg bg-bg shadow-hairline">
            {matches.map((file) => (
              <li
                key={file}
                className="flex h-14 items-center gap-3 px-4 [&+&]:shadow-[inset_0_1px_0_var(--color-hairline)]"
              >
                <FileTextIcon aria-hidden="true" className="size-[18px] shrink-0 text-icon" />
                <span className="min-w-0 flex-1 truncate font-medium">{file}</span>
              </li>
            ))}
          </ul>
        )}
    </div>
  )
}
