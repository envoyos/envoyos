/**
 * Keep first-use setup available even before the first account exists.
 * @stability unstable
 * @since 0.0.1
 */
import { Button } from "@envoyos/ui/button"
import { PlusIcon } from "@envoyos/ui/icons"
import { type ReactNode, useState } from "react"

/**
 * A section heading with an add button. `children` renders the dialog the button opens and receives its `close`.
 * @internal
 */
export function ConnectionHeader(
  { title, label, children }: { title: string; label: string; children: (close: () => void) => ReactNode }
) {
  const [open, setOpen] = useState(false)

  return (
    <header className="mx-3 mt-4 flex flex-wrap items-center justify-between gap-2 @min-[720px]:mx-[22px]">
      <h2 className="font-medium">{title}</h2>
      <Button size="sm" onClick={() => setOpen(true)}>
        <PlusIcon size={14} />
        {label}
      </Button>
      {open && children(() => setOpen(false))}
    </header>
  )
}
