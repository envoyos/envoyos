import { Avatar } from "@envoyos/tide-ui/avatar"
import { cn } from "@envoyos/tide-ui/lib/cn"
import { useCallback } from "react"
import type { AccountToday } from "../shared/Counts.ts"

// An account no capture has named yet goes by the end of its id, so two of them still read apart.
const nameOf = (account: AccountToday) =>
  account.viewerId === null
    ? "Signed out"
    : account.handle === null
    ? `Account ${account.viewerId.slice(-4)}`
    : `@${account.handle}`

/** Which X account's numbers show: all of them, or one. Shown once more than one captured today. */
export function Accounts({
  accounts,
  selected,
  onSelect
}: {
  readonly accounts: ReadonlyArray<AccountToday>
  /** The selected account's X id; `undefined` for all. */
  readonly selected: string | null | undefined
  readonly onSelect: (viewerId: string | null | undefined) => void
}) {
  if (accounts.length < 2) return null
  const chips = [
    { key: "all", label: "All", avatarUrl: null, viewerId: undefined },
    ...accounts.map((account) => ({
      key: account.viewerId ?? "none",
      label: nameOf(account),
      avatarUrl: account.avatarUrl,
      viewerId: account.viewerId
    }))
  ]
  return (
    <fieldset aria-label="Account" className="-mx-4 flex min-w-0 gap-1.5 overflow-x-auto px-4 [scrollbar-width:none]">
      {chips.map((chip) => (
        <Chip
          key={chip.key}
          viewerId={chip.viewerId}
          label={chip.label}
          avatarUrl={chip.avatarUrl}
          pressed={chip.viewerId === selected}
          onSelect={onSelect}
        />
      ))}
    </fieldset>
  )
}

function Chip({
  viewerId,
  label,
  avatarUrl,
  pressed,
  onSelect
}: {
  readonly viewerId: string | null | undefined
  readonly label: string
  /** The account's avatar on X's servers, when a capture showed it. */
  readonly avatarUrl: string | null
  readonly pressed: boolean
  readonly onSelect: (viewerId: string | null | undefined) => void
}) {
  const select = useCallback(() => onSelect(viewerId), [onSelect, viewerId])
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={select}
      className={cn(
        "inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full px-3 text-[13px] font-medium whitespace-nowrap",
        avatarUrl === null ? "focus-ring" : "focus-ring pl-1",
        "transition-[background-color,color] duration-150",
        pressed ? "bg-accent-solid text-white" : "bg-bg-3 text-fg-muted hover:text-fg"
      )}
    >
      {avatarUrl !== null && <Avatar name={label} src={avatarUrl} size="xs" aria-hidden />}
      {label}
    </button>
  )
}
