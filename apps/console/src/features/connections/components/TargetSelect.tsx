/**
 * Pick what an app reaches inside an account, such as one repository.
 * @stability unstable
 * @since 0.0.1
 */
import { useAtomRefresh, useAtomSet, useAtomValue } from "@envoyos/react/Runtime"
import { Button } from "@envoyos/ui/button"
import { Select, SelectContent, SelectEmpty, SelectItem, SelectSearch, SelectTrigger } from "@envoyos/ui/select"
import { SkeletonBox } from "@envoyos/ui/skeleton"
import { AsyncResult } from "effect/reactivity"
import { useEffect } from "react"

import { failureMessage } from "../../../lib/failureMessage.ts"
import { targetsAtom } from "../atoms/bindings.ts"
import { targetName } from "../model/access.ts"
import type { TargetPage } from "../model/binding.ts"

/**
 * One thing an account reaches, as the picker lists it.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Target = TargetPage["targets"][number]

/**
 * A searchable list of the account's targets of one kind, read as it opens. `current` names a saved target that is not
 * on the pages read so far.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function TargetSelect({ account, kind, value, current, disabled = false, invalid = false, change, settle }: {
  account: string
  kind: string
  value: string
  current?: string | undefined
  disabled?: boolean
  invalid?: boolean
  change: (target: Target) => void
  /** Receives the saved target, or the only one there is, once the first page is read. */
  settle?: (target: Target) => void
}) {
  const atom = targetsAtom(account)(kind)
  const result = useAtomValue(atom)
  const more = useAtomSet(atom)
  const refresh = useAtomRefresh(atom)

  const pages = AsyncResult.isSuccess(result) ? result.value : undefined
  const targets = pages?.items.flatMap((page) => page.targets) ?? []
  const label = targets.find((item) => item.id === value)?.label ?? (value ? current ?? value : undefined)
  const name = targetName(kind)
  const loading = AsyncResult.isInitial(result)

  const settled = targets.find((item) => item.id === value) ??
    (!value && targets.length === 1 && !pages?.items.at(-1)?.next ? targets[0] : undefined)
  const settledId = settled?.id

  useEffect(() => {
    if (settled) settle?.(settled)
    // Runs once for each target, not for each render's new callback.
  }, [settledId])

  if (AsyncResult.isFailure(result)) {
    return (
      <div role="alert" className="flex min-h-8 flex-wrap items-center gap-2 text-xs text-danger-fg">
        {failureMessage(result) ?? "Couldn’t read this account."}
        <Button type="button" size="sm" variant="secondary" onClick={refresh}>Try again</Button>
      </div>
    )
  }

  // The account itself is the only target, so there is nothing to ask.
  if (kind === "account" && (loading || targets.length === 1)) return null

  return (
    <div className="flex min-w-0 flex-1 items-center gap-2">
      <Select<string>
        items={targets.map((item) => ({ value: item.id, label: item.label }))}
        value={value || null}
        disabled={disabled || loading || !targets.length}
        onValueChange={(id) => {
          const target = targets.find((item) => item.id === id)
          if (target) change(target)
        }}
      >
        <SelectTrigger className="h-8 w-full" aria-label={name} aria-busy={loading} aria-invalid={invalid}>
          <span className={"min-w-0 flex-1 truncate text-left" + (label ? "" : " text-fg-subtle")}>
            {loading ? <SkeletonBox width="60%" height={12} /> : label ??
              (targets.length ? "Choose a " + name.toLowerCase() : "Nothing to choose from")}
          </span>
        </SelectTrigger>
        <SelectContent>
          {targets.length > 7 && <SelectSearch placeholder={"Search " + name.toLowerCase()} />}
          {targets.length > 7 && <SelectEmpty>No matches</SelectEmpty>}
          {targets.map((item) => <SelectItem key={item.id} value={item.id}>{item.label}</SelectItem>)}
        </SelectContent>
      </Select>
      {pages && !pages.done && pages.items.at(-1)?.next && (
        <Button type="button" size="sm" variant="ghost" loading={result.waiting} onClick={() => more()}>
          Show more
        </Button>
      )}
    </div>
  )
}
