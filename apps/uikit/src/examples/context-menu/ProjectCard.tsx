/**
 * Context menu example: a project card with a right-click menu that confirms before it deletes.
 * @stability unstable
 * @since 0.0.1
 */
import { useState } from "react"

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle
} from "@envoyos/ui/alert-dialog"
import { Avatar } from "@envoyos/ui/avatar"
import {
  ContextMenu,
  ContextMenuCheckboxItem,
  ContextMenuContent,
  ContextMenuGroup,
  ContextMenuItem,
  ContextMenuLabel,
  ContextMenuSeparator,
  ContextMenuSub,
  ContextMenuSubContent,
  ContextMenuSubTrigger,
  ContextMenuTrigger
} from "@envoyos/ui/context-menu"
import {
  BellIcon,
  BellOffIcon,
  CopyIcon,
  ExternalLinkIcon,
  PauseIcon,
  PlayIcon,
  PlusIcon,
  QrCodeIcon,
  Share2Icon,
  Trash2Icon
} from "@envoyos/ui/icons"
import { cn } from "@envoyos/ui/lib/cn"
import { toast } from "@envoyos/ui/toast"

const MEMBERS = ["Ana Silva", "Tomás Reyes", "Mira Okafor", "Jonah Pierce"] as const

const copy = (value: string, copied: string, description: string) => {
  navigator.clipboard.writeText(value).then(
    () => toast.success(copied, { description }),
    () => toast.error("Couldn’t copy", { description: "Allow clipboard access and try again." })
  )
}

/**
 * A project card with a right-click menu that confirms before it deletes.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function ProjectCard() {
  const [notifications, setNotifications] = useState(true)

  const [paused, setPaused] = useState(false)

  const [confirmingDelete, setConfirmingDelete] = useState(false)

  const runAction = (value: string) => {
    if (value === "task") toast.success("Created a task in Website")
    if (value === "copy") copy("https://app.example.com/p/website", "Link copied", "app.example.com/p/website")
    if (value === "invite") copy("https://app.example.com/join/7Hq2", "Invite link copied", "It works for 7 days.")
    if (value === "qr") toast("Showing the QR code for Website")
    if (value === "open") toast("Opened Website in a new tab")
    if (value === "delete") setConfirmingDelete(true)
    if (value === "pause") {
      setPaused(!paused)
      toast(paused ? "Website resumed" : "Website paused")
    }
  }

  return (
    <>
      <ContextMenu onAction={runAction}>
        <ContextMenuTrigger
          aria-label="Website, right-click for actions"
          className={cn(
            "flex h-32 w-full max-w-xs flex-col justify-between rounded-lg bg-panel p-4 shadow-card transition-colors",
            paused ? "text-fg-muted" : "text-fg"
          )}
        >
          <span className="flex items-center justify-between">
            <span className="grid size-7 place-items-center rounded-full bg-bg-3">
              {notifications ?
                <BellIcon aria-label="Notifications on" className="size-4" /> :
                <BellOffIcon aria-label="Notifications off" className="size-4" />}
            </span>
            <span className="rounded-full bg-bg-3 px-2.5 py-1 text-[12px] font-semibold">
              {paused ? "Paused" : "Active"}
            </span>
          </span>
          <span className="flex items-end justify-between">
            <span className="font-display text-base leading-none font-semibold tracking-[-0.02em]">Website</span>
            <span className="flex -space-x-1.5">
              {MEMBERS.map((name) => <Avatar key={name} size="sm" name={name} className="ring-2 ring-panel" />)}
            </span>
          </span>
        </ContextMenuTrigger>
        <ContextMenuContent>
          <ContextMenuGroup>
            <ContextMenuLabel>Website</ContextMenuLabel>
            <ContextMenuItem value="task" icon={<PlusIcon aria-hidden="true" />} shortcut="mod+n">
              New task
            </ContextMenuItem>
            <ContextMenuItem value="copy" icon={<CopyIcon aria-hidden="true" />} shortcut="mod+c">
              Copy project link
            </ContextMenuItem>
            <ContextMenuSub>
              <ContextMenuSubTrigger icon={<Share2Icon aria-hidden="true" />}>Share</ContextMenuSubTrigger>
              <ContextMenuSubContent>
                <ContextMenuItem value="invite" icon={<CopyIcon aria-hidden="true" />}>
                  Copy invite link
                </ContextMenuItem>
                <ContextMenuItem value="qr" icon={<QrCodeIcon aria-hidden="true" />}>
                  QR code
                </ContextMenuItem>
              </ContextMenuSubContent>
            </ContextMenuSub>
            <ContextMenuItem value="open" icon={<ExternalLinkIcon aria-hidden="true" />}>
              Open in a new tab
            </ContextMenuItem>
          </ContextMenuGroup>
          <ContextMenuSeparator />
          <ContextMenuCheckboxItem value="notifications" checked={notifications} onCheckedChange={setNotifications}>
            Notifications
          </ContextMenuCheckboxItem>
          <ContextMenuItem
            value="pause"
            icon={paused ? <PlayIcon aria-hidden="true" /> : <PauseIcon aria-hidden="true" />}
          >
            {paused ? "Resume project" : "Pause project"}
          </ContextMenuItem>
          <ContextMenuItem value="delete" icon={<Trash2Icon aria-hidden="true" />} destructive>
            Delete project
          </ContextMenuItem>
        </ContextMenuContent>
      </ContextMenu>
      <AlertDialog open={confirmingDelete} onOpenChange={setConfirmingDelete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete the Website project?</AlertDialogTitle>
            <AlertDialogDescription>Its tasks, files and history are deleted for good.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction action={() => toast.success("Deleted Website")}>Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
