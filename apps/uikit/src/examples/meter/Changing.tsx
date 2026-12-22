/**
 * Meter example: a storage meter that follows uploads and deletions.
 * @stability unstable
 * @since 0.0.1
 */
import { useState } from "react"

import { Button } from "@envoyos/ui/button"
import { Trash2Icon, UploadIcon } from "@envoyos/ui/icons"
import { Meter } from "@envoyos/ui/meter"
import { toast } from "@envoyos/ui/toast"

const CAPACITY = 40

/**
 * A storage meter that follows uploads and deletions.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Changing() {
  const [used, setUsed] = useState(18)

  const upload = () => {
    const next = Math.min(used + 4, CAPACITY)
    setUsed(next)

    if (next / CAPACITY >= 0.9) {
      toast.warning("Storage is almost full", { description: `${CAPACITY - next} GB left on your plan.` })
    }
  }

  const free = () => {
    const freed = Math.min(used, 8)
    setUsed(used - freed)
    toast.success("Old backups deleted", { description: `${freed} GB freed.` })
  }

  return (
    <div className="flex w-full max-w-[400px] flex-col gap-5">
      <Meter value={used} max={CAPACITY} label="Storage used" format={(value) => `${value} of ${CAPACITY} GB`} />
      <div className="flex flex-wrap gap-2">
        <Button onClick={upload} disabled={used >= CAPACITY}>
          <UploadIcon aria-hidden="true" />
          Upload 4 GB
        </Button>
        <Button variant="secondary" onClick={free} disabled={used === 0}>
          <Trash2Icon aria-hidden="true" />
          Delete old backups
        </Button>
      </div>
    </div>
  )
}
