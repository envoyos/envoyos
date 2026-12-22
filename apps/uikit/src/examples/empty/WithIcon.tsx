/**
 * Empty example: an empty state with an icon, replaced by the files once a folder is connected.
 * @stability unstable
 * @since 0.0.1
 */
import { useState } from "react"

import { Button } from "@envoyos/ui/button"
import { Empty } from "@envoyos/ui/empty"
import { FileSpreadsheetIcon, FileTextIcon, FolderIcon, FolderOpenIcon, ImageIcon, UnplugIcon } from "@envoyos/ui/icons"
import { toast } from "@envoyos/ui/toast"

const SYNCED = [
  { name: "Brand guidelines.pdf", size: "4.2 MB", icon: <FileTextIcon aria-hidden="true" /> },
  { name: "Q3 budget.xlsx", size: "312 KB", icon: <FileSpreadsheetIcon aria-hidden="true" /> },
  { name: "Launch hero.png", size: "1.8 MB", icon: <ImageIcon aria-hidden="true" /> }
] as const

/**
 * An empty state with an icon, replaced by the files once a folder is connected.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function WithIcon() {
  const [connected, setConnected] = useState(false)

  // Returning the promise keeps the button pending while the folder connects.
  const connect = () =>
    new Promise((resolve) => setTimeout(resolve, 1200)).then(() => {
      setConnected(true)
      toast.success("Folder connected", { description: "Design, 3 files synced." })
    })

  if (!connected) {
    return (
      <Empty
        icon={<FolderIcon aria-hidden="true" />}
        title="No files synced"
        description="Choose a folder on this computer. Its files show up here and stay in sync."
        actions={
          <Button variant="outline" onClick={connect}>
            <FolderOpenIcon aria-hidden="true" />
            Choose a folder
          </Button>
        }
      />
    )
  }

  return (
    <div className="flex w-full max-w-[440px] flex-col gap-3">
      <ul className="overflow-hidden rounded-lg bg-bg shadow-hairline">
        {SYNCED.map((file) => (
          <li
            key={file.name}
            className="flex h-14 items-center gap-3 px-4 [&+&]:shadow-[inset_0_1px_0_var(--color-hairline)]"
          >
            <span className="grid shrink-0 place-items-center text-icon [&_svg]:size-[18px]">{file.icon}</span>
            <span className="min-w-0 flex-1 truncate font-medium">{file.name}</span>
            <span className="shrink-0 text-sm text-fg-muted">{file.size}</span>
          </li>
        ))}
      </ul>
      <Button variant="ghost" className="self-center" onClick={() => setConnected(false)}>
        <UnplugIcon aria-hidden="true" />
        Disconnect folder
      </Button>
    </div>
  )
}
