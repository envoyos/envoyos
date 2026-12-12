import { Button } from "@envoyos/tide-ui/button"
import { Input } from "@envoyos/tide-ui/input"
import { cn } from "@envoyos/tide-ui/lib/cn"
import { Popover, PopoverContent, PopoverTrigger } from "@envoyos/tide-ui/popover"
import { type ChangeEvent, type FormEvent, useCallback, useState } from "react"
import { authorOf } from "../model/search.ts"
import { PILL } from "./FilterSelect.tsx"

/** The author filter: a pill that opens a field for a handle; empty turns it off. */
export function AuthorFilter({
  author,
  onChange
}: {
  readonly author: string | undefined
  readonly onChange: (author: string | undefined) => void
}) {
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState(author ?? "")
  const openChange = useCallback((next: boolean) => {
    setOpen(next)
    if (next) setDraft(author ?? "")
  }, [author])
  const type = useCallback((event: ChangeEvent<HTMLInputElement>) => setDraft(event.currentTarget.value), [])
  const apply = useCallback((event: FormEvent) => {
    event.preventDefault()
    onChange(authorOf(draft))
    setOpen(false)
  }, [draft, onChange])
  const clear = useCallback(() => {
    onChange(undefined)
    setOpen(false)
  }, [onChange])

  return (
    <Popover open={open} onOpenChange={openChange}>
      <PopoverTrigger
        bare
        aria-label={`Author: ${author === undefined ? "Anyone" : `@${author}`}`}
        data-on={author === undefined ? undefined : ""}
        className={cn(PILL, "inline-flex items-center text-[14px]")}
      >
        <span className={cn("text-fg-muted", author !== undefined && "text-current opacity-80")}>Author:</span>
        <span className="max-w-[14ch] truncate font-medium">{author === undefined ? "Anyone" : `@${author}`}</span>
      </PopoverTrigger>
      <PopoverContent className="w-[280px]">
        <form onSubmit={apply} className="flex flex-col gap-3">
          <label htmlFor="library-author" className="text-sm font-medium text-fg-muted">Posts by</label>
          <Input
            id="library-author"
            size="sm"
            value={draft}
            onChange={type}
            placeholder="@handle"
            autoComplete="off"
            spellCheck={false}
          />
          <div className="flex justify-end gap-2">
            {author === undefined ? null : <Button variant="ghost" size="sm" onClick={clear}>Anyone</Button>}
            <Button type="submit" size="sm">Show</Button>
          </div>
        </form>
      </PopoverContent>
    </Popover>
  )
}
