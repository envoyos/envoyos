/**
 * Progress example: an upload whose bar fills as files are sent, with a cancel button.
 * @stability unstable
 * @since 0.0.1
 */
import { useEffect, useRef, useState } from "react"

import { Button } from "@envoyos/ui/button"
import { UploadIcon, XIcon } from "@envoyos/ui/icons"
import { Progress } from "@envoyos/ui/progress"
import { toast } from "@envoyos/ui/toast"

/**
 * An upload whose bar fills as files are sent, with a cancel button.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Determinate() {
  const [value, setValue] = useState(0)
  const [running, setRunning] = useState(false)
  const timer = useRef(0)

  useEffect(() => () => window.clearInterval(timer.current), [])

  const start = () => {
    let progress = 0

    window.clearInterval(timer.current)
    setValue(0)
    setRunning(true)

    timer.current = window.setInterval(() => {
      progress = Math.min(100, progress + 4 + Math.round(Math.random() * 8))
      setValue(progress)

      if (progress === 100) {
        window.clearInterval(timer.current)
        setRunning(false)
        toast.success("6 files uploaded", { description: "brand-assets, 48 MB" })
      }
    }, 250)
  }

  const cancel = () => {
    window.clearInterval(timer.current)
    setRunning(false)
    setValue(0)
    toast("Upload canceled")
  }

  const label = value >= 100 ? "Uploaded brand-assets" : running ? "Uploading brand-assets" : "brand-assets, 6 files"

  return (
    <div className="flex w-full max-w-[400px] flex-col gap-5">
      <Progress value={value} label={label} showValue />
      <div className="flex gap-2">
        {running ?
          (
            <Button variant="secondary" onClick={cancel}>
              <XIcon aria-hidden="true" />
              Cancel
            </Button>
          ) :
          (
            <Button onClick={start}>
              <UploadIcon aria-hidden="true" />
              {value >= 100 ? "Upload again" : "Upload"}
            </Button>
          )}
      </div>
    </div>
  )
}
