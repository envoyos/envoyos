/**
 * The select an automation's sentence is made of.
 * @stability unstable
 * @since 0.0.1
 */
import { Select, SelectContent, SelectGroup, SelectGroupLabel, SelectItem, SelectTrigger } from "@envoyos/ui/select"
import type { ReactNode } from "react"

/**
 * One choice: its words, an optional app mark and an optional second line.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface RuleOption {
  readonly id: string
  readonly name: string
  readonly icon?: ReactNode
  readonly note?: string
}

/**
 * Choices under one heading. A group without a `label` comes first and needs none.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface RuleOptionGroup {
  readonly label?: string
  readonly options: ReadonlyArray<RuleOption>
}

const Options = ({ options }: { options: ReadonlyArray<RuleOption> }) =>
  options.map((option) => (
    <SelectItem key={option.id} value={option.id}>
      <span className="flex min-w-0 items-center gap-2">
        {option.icon}
        <span className="grid min-w-0">
          <span className="wrap-anywhere">{option.name}</span>
          {option.note && <span className="text-xs text-fg-muted">{option.note}</span>}
        </span>
      </span>
    </SelectItem>
  ))

/**
 * A choice inside the sentence. Its accessible name is `label`, since the words around it are its visible label.
 * `placeholder` shows when nothing is chosen, or when the chosen value is no longer offered.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function RuleChoice({ label, value, groups, placeholder = "Choose…", invalid = false, change }: {
  label: string
  value: string
  groups: ReadonlyArray<RuleOptionGroup>
  placeholder?: ReactNode
  invalid?: boolean
  change: (id: string) => void
}) {
  const shown = groups.filter((group) => group.options.length)
  const selected = shown.flatMap((group) => group.options).find((option) => option.id === value)

  return (
    <Select<string>
      value={selected ? value : null}
      onValueChange={(id) => {
        if (id !== null && id !== value) change(id)
      }}
    >
      <SelectTrigger
        aria-label={label}
        aria-invalid={invalid || undefined}
        className="h-8 w-auto max-w-full min-w-0 gap-2 text-[13px] font-medium"
      >
        {selected?.icon}
        <span className={"flex min-w-0 items-center gap-1.5" + (selected ? "" : " text-fg-muted")}>
          {selected ? <span className="truncate">{selected.name}</span> : placeholder}
        </span>
      </SelectTrigger>
      <SelectContent className="min-w-[min(18rem,var(--available-width))]">
        {shown.map((group, position) =>
          group.label ?
            (
              <SelectGroup key={group.label + position}>
                <SelectGroupLabel>{group.label}</SelectGroupLabel>
                <Options options={group.options} />
              </SelectGroup>
            ) :
            <Options key="first" options={group.options} />
        )}
      </SelectContent>
    </Select>
  )
}
