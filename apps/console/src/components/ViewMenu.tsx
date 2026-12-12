/**
 * Keyboard and pointer controls for resource views.
 * @stability unstable
 * @since 0.0.1
 */
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger
} from "@envoyos/ui/dropdown-menu"
import { ArrowDownUpIcon, ChevronDownIcon, FilterIcon, X } from "@envoyos/ui/icons"

const trigger =
  "inline-flex h-7 min-w-0 shrink-0 items-center gap-1.5 rounded-md px-2 text-xs font-medium text-fg-muted hover:bg-hover hover:text-fg data-open:bg-selected data-open:text-fg"

interface Options {
  label: string
  value: string
  options: ReadonlyArray<string>
  change: (value: string) => void
}

function Choices({ label, value, options, change }: Options) {
  return (
    <DropdownMenuRadioGroup
      aria-label={label}
      value={value}
      onValueChange={(next) => {
        if (next !== null) change(next)
      }}
    >
      {options.map((item) => (
        <DropdownMenuRadioItem closeOnSelect key={item} value={item}>
          <span className="truncate capitalize">{item}</span>
        </DropdownMenuRadioItem>
      ))}
    </DropdownMenuRadioGroup>
  )
}

/**
 * Show the active option beside its trigger.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ViewMenu(props: Options) {
  const sort = props.label === "Sort by"

  return (
    <DropdownMenu>
      <DropdownMenuTrigger bare aria-label={props.label + ", " + props.value} className={trigger}>
        {sort && <ArrowDownUpIcon size={14} />}
        <span className="capitalize">{sort && props.value === "Default" ? "Sort" : props.value}</span>
        {!sort && <ChevronDownIcon size={12} />}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuGroup>
          <DropdownMenuLabel>{props.label}</DropdownMenuLabel>
          <Choices {...props} />
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/**
 * Narrow the current collection by any available dimension.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function Filters({ groups }: { groups: ReadonlyArray<Options> }) {
  const available = groups.filter((group) => group.options.length > 0 || group.value)
  if (!available.length) return null

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger bare aria-label="Add filter" className={trigger}>
          <FilterIcon size={14} />Filter
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {available.map((group) => (
            <DropdownMenuSub key={group.label}>
              <DropdownMenuSubTrigger>
                {group.label}
                <span className="truncate text-xs text-fg-muted">{group.value}</span>
              </DropdownMenuSubTrigger>
              <DropdownMenuSubContent>
                <Choices {...group} />
              </DropdownMenuSubContent>
            </DropdownMenuSub>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
      {available.filter((group) => group.value).map(({ label, value, change }) => (
        <button
          type="button"
          key={label}
          aria-label={"Remove " + label + " filter"}
          onClick={() => change("")}
          className="inline-flex max-w-40 items-center gap-1.5 rounded-md border border-hairline bg-field px-2 py-1 text-fg hover:bg-hover"
        >
          <span className="truncate capitalize">{value}</span>
          <X size={12} className="shrink-0" />
        </button>
      ))}
    </>
  )
}
