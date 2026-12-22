/**
 * File input example: a hidden file input opened by a button, adding several files to a list.
 * @stability unstable
 * @since 0.0.1
 */
import { type ChangeEvent, useRef, useState } from "react"

import { Button } from "@envoyos/ui/button"
import { FileInput } from "@envoyos/ui/file-input"
import { UploadIcon } from "@envoyos/ui/icons"

const MAX_FILES = 4

/**
 * A hidden file input opened by a button, adding several files to a list.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function UploadButton() {
  const input = useRef<HTMLInputElement>(null)
  const [names, setNames] = useState<ReadonlyArray<string>>([])

  const full = names.length >= MAX_FILES

  const open = () => input.current?.click()

  const attach = (event: ChangeEvent<HTMLInputElement>) => {
    const chosen = Array.from(event.currentTarget.files ?? [], (file) => file.name)

    // Clear the selection so choosing the same file again still fires a change.
    event.currentTarget.value = ""
    setNames((current) => [...current, ...chosen].slice(0, MAX_FILES))
  }

  return (
    <div className="flex w-full max-w-72 flex-col gap-3">
      <FileInput
        hidden
        multiple
        ref={input}
        aria-label="Add audio files"
        accept=".mp3,.wav,.ogg,.m4a"
        onChange={attach}
      />
      <ul className="flex flex-col gap-1 text-[13px]">
        {names.length === 0 ? <li className="text-fg-subtle">No tracks yet</li> : null}
        {names.map((name, index) => (
          <li key={`${index}-${name}`} className="truncate">
            {name}
          </li>
        ))}
      </ul>
      <Button disabled={full} onClick={open} className="self-start">
        <UploadIcon aria-hidden="true" />
        {full ? `${MAX_FILES} tracks is the limit` : "Add tracks"}
      </Button>
    </div>
  )
}
