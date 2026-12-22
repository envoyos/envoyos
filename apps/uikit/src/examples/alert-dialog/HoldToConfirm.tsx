/**
 * Alert dialog example: erasing a project's data takes a press and hold.
 * @stability unstable
 * @since 0.0.1
 */
import { useState } from "react"

import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogHoldAction,
  AlertDialogTitle,
  AlertDialogTrigger
} from "@envoyos/ui/alert-dialog"
import { Button } from "@envoyos/ui/button"
import { EraserIcon, RotateCcwIcon } from "@envoyos/ui/icons"
import { Meter } from "@envoyos/ui/meter"
import { toast } from "@envoyos/ui/toast"

const STORAGE = { used: 3.4, files: 1204 } as const

const gigabytes = (value: number) => `${value} of 5 GB`

/**
 * Erasing a project's data takes a press and hold.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function HoldToConfirm() {
  const [erased, setErased] = useState(false)

  const erase = () => {
    setErased(true)
    toast.success("Website data erased", { description: `${STORAGE.files.toLocaleString("en")} files removed.` })
  }

  return (
    <div className="flex w-full max-w-[400px] flex-col gap-4 rounded-xl bg-bg p-4 shadow-hairline">
      <Meter value={erased ? 0 : STORAGE.used} max={5} label="Website storage" format={gigabytes} />
      <div className="flex items-center justify-between gap-3">
        <span className="text-sm text-fg-muted">
          {erased ? "No files" : `${STORAGE.files.toLocaleString("en")} files`}
        </span>
        {erased ?
          (
            <Button variant="ghost" onClick={() => setErased(false)}>
              <RotateCcwIcon aria-hidden="true" />
              Reset
            </Button>
          ) :
          (
            <AlertDialog>
              <AlertDialogTrigger>
                <EraserIcon aria-hidden="true" />
                Erase data
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader icon={<EraserIcon aria-hidden="true" />}>
                  <AlertDialogTitle>Erase all data in Website?</AlertDialogTitle>
                  <AlertDialogDescription>
                    Every file, comment and activity entry goes. Your account stays untouched.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel variant="ghost">Cancel</AlertDialogCancel>
                  <AlertDialogHoldAction
                    label="Hold to erase"
                    holdingLabel="Keep holding"
                    doneLabel="Erased"
                    onConfirm={erase}
                  />
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          )}
      </div>
    </div>
  )
}
