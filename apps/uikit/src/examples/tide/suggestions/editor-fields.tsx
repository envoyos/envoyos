import {
  type ChangeEvent,
  createContext,
  type KeyboardEvent,
  type ReactNode,
  useCallback,
  useContext,
  useState
} from "react"

import { ArrowDownIcon, ArrowUpIcon, PlusIcon, Trash2Icon } from "lucide-react"

import { Button } from "@envoyos/ui/button"
import { Input } from "@envoyos/ui/input"
import { cn } from "@envoyos/ui/lib/cn"
import { Textarea } from "@envoyos/ui/textarea"

/** What a key does in any of the editor's fields: Esc cancels and ⌘↩ saves. The editor's frame provides it. */
export const EditorKeys = createContext<(event: KeyboardEvent<HTMLElement>) => void>(() => {})

/** How long a text is against its limit: "212 / 280", warned near it, "12 over" past it. */
export function Count({ length, limit }: { readonly length: number; readonly limit: number }) {
  const over = length - limit
  return (
    <span
      className={cn(
        "text-[13px] leading-[18px] tabular whitespace-nowrap",
        over > 0 ? "font-medium text-danger" : limit - length <= 20 ? "text-warning" : "text-fg-subtle"
      )}
    >
      {over > 0 ? `${over.toLocaleString()} over` : `${length.toLocaleString()} / ${limit.toLocaleString()}`}
    </span>
  )
}

/** One labelled field, its count beside the label when it has a limit. */
export function Field({ label, children, length, limit }: {
  readonly label: string
  readonly children: ReactNode
  readonly length?: number | undefined
  readonly limit?: number | undefined
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center gap-1">
        <span className="flex-1 text-[13px] leading-[18px] font-semibold text-fg-muted">{label}</span>
        {length === undefined || limit === undefined ? null : <Count length={length} limit={limit} />}
      </div>
      {children}
    </div>
  )
}

/** One item of a list being edited: its label and count, then move up, move down and remove, then its fields. */
export function ListField({ label, name, itemKey, index, total, least, length, limit, onMove, onRemove, children }: {
  readonly label: string
  /** "post 2", "beat 3", "section 1", for the buttons' names. */
  readonly name: string
  readonly itemKey: number
  readonly index: number
  readonly total: number
  readonly least: number
  readonly length?: number | undefined
  readonly limit?: number | undefined
  readonly onMove: (key: number, by: -1 | 1) => void
  readonly onRemove: (key: number) => void
  readonly children: ReactNode
}) {
  const up = useCallback(() => onMove(itemKey, -1), [itemKey, onMove])
  const down = useCallback(() => onMove(itemKey, 1), [itemKey, onMove])
  const remove = useCallback(() => onRemove(itemKey), [itemKey, onRemove])
  return (
    <li className="flex flex-col gap-1.5">
      <div className="flex items-center gap-1">
        <span className="flex-1 text-[13px] leading-[18px] font-semibold text-fg-muted">{label}</span>
        {length === undefined || limit === undefined ? null : <Count length={length} limit={limit} />}
        <Button variant="ghost" size="icon-xs" aria-label={`Move ${name} up`} disabled={index === 0} onClick={up}>
          <ArrowUpIcon aria-hidden="true" />
        </Button>
        <Button
          variant="ghost"
          size="icon-xs"
          aria-label={`Move ${name} down`}
          disabled={index === total - 1}
          onClick={down}
        >
          <ArrowDownIcon aria-hidden="true" />
        </Button>
        <Button
          variant="ghost"
          size="icon-xs"
          aria-label={`Remove ${name}`}
          disabled={total <= least}
          onClick={remove}
        >
          <Trash2Icon aria-hidden="true" />
        </Button>
      </div>
      {children}
    </li>
  )
}

/** A text field that keeps its own handler: a multi-line `Textarea`, or one line. */
export function TextField(
  { label, value, onChange, maxLength, lines = "many", optional = false, focusOnMount = false }: {
    readonly label: string
    readonly value: string
    readonly onChange: (value: string) => void
    readonly maxLength: number
    readonly focusOnMount?: boolean
    readonly lines?: "one" | "few" | "many" | "inline"
    readonly optional?: boolean
  }
) {
  const changeLine = useCallback((event: ChangeEvent<HTMLInputElement>) => onChange(event.target.value), [onChange])
  const changeText = useCallback((event: ChangeEvent<HTMLTextAreaElement>) => onChange(event.target.value), [onChange])
  const onKeyDown = useContext(EditorKeys)
  const focusField = useCallback((field: HTMLTextAreaElement | null) => {
    if (focusOnMount) field?.focus()
  }, [focusOnMount])
  const placeholder = optional ? "Optional" : undefined
  if (lines === "one") {
    return (
      <Input
        aria-label={label}
        value={value}
        onChange={changeLine}
        onKeyDown={onKeyDown}
        maxLength={maxLength}
        {...(placeholder === undefined ? {} : { placeholder })}
      />
    )
  }
  if (lines === "inline") {
    return (
      <Textarea
        aria-label={label}
        value={value}
        ref={focusField}
        rows={1}
        onChange={changeText}
        onKeyDown={onKeyDown}
        maxLength={maxLength}
        placeholder={label}
        className="min-h-5 max-h-none rounded-none bg-transparent! p-0 text-[15px] leading-5 tracking-normal caret-accent shadow-none! transition-none"
      />
    )
  }
  return (
    <Textarea
      aria-label={label}
      value={value}
      onChange={changeText}
      onKeyDown={onKeyDown}
      maxLength={maxLength}
      {...(placeholder === undefined ? {} : { placeholder })}
      className={cn(
        "text-[15px] leading-5",
        lines === "few" ? "min-h-[64px]" : "min-h-[88px]"
      )}
    />
  )
}

/** A list item with a key that stays with it as it moves. */
export interface Keyed<A> {
  readonly key: number
  readonly value: A
}

/** A list being edited: items keyed for good, moved, removed and added within `min` and `max`. */
export function useKeyedList<A>(initial: ReadonlyArray<A>, min: number, max: number) {
  const [list, setList] = useState(() => ({
    items: initial.map((value, key): Keyed<A> => ({ key, value })),
    next: initial.length
  }))
  const change = useCallback((key: number, value: A) => {
    setList((current) => ({ ...current, items: current.items.map((item) => item.key === key ? { key, value } : item) }))
  }, [])
  const move = useCallback((key: number, by: -1 | 1) => {
    setList((current) => {
      const from = current.items.findIndex((item) => item.key === key)
      const to = from + by
      if (from === -1 || to < 0 || to >= current.items.length) return current
      const moved = [...current.items]
      ;[moved[from], moved[to]] = [moved[to]!, moved[from]!]
      return { ...current, items: moved }
    })
  }, [])
  const remove = useCallback((key: number) => {
    setList((current) =>
      current.items.length <= min ? current : { ...current, items: current.items.filter((item) => item.key !== key) }
    )
  }, [min])
  const add = useCallback((value: A) => {
    setList((current) =>
      current.items.length >= max ? current : {
        items: [...current.items, { key: current.next, value }],
        next: current.next + 1
      }
    )
  }, [max])
  return { items: list.items, change, move, remove, add, full: list.items.length >= max, least: min }
}

export function AddButton({ label, disabled, onAdd }: {
  readonly label: string
  readonly disabled: boolean
  readonly onAdd: () => void
}) {
  return (
    <Button variant="ghost" size="sm" onClick={onAdd} disabled={disabled} className="self-start">
      <PlusIcon aria-hidden="true" />
      {label}
    </Button>
  )
}
