/**
 * File input example: a labeled file chooser that names the chosen file.
 * @stability unstable
 * @since 0.0.1
 */
import { type ChangeEvent, useId, useState } from "react"

import { FileInput } from "@envoyos/ui/file-input"
import { Label } from "@envoyos/ui/label"

const SIZE = new Intl.NumberFormat("en", { style: "unit", unit: "kilobyte", maximumFractionDigits: 0 })

/**
 * A labeled file chooser that names the chosen file.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Basic() {
  const id = useId()
  const [file, setFile] = useState<File | null>(null)

  const choose = (event: ChangeEvent<HTMLInputElement>) => {
    setFile(event.currentTarget.files?.[0] ?? null)
  }

  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id}>Invoice</Label>
      <FileInput id={id} accept="application/pdf" onChange={choose} className="text-[13px] text-fg-muted" />
      <p className="text-xs text-fg-subtle" aria-live="polite">
        {file === null ? "PDF only." : `${file.name}, ${SIZE.format(file.size / 1000)}`}
      </p>
    </div>
  )
}
