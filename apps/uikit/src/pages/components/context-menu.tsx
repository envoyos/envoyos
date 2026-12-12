import { useCallback, useState } from "react"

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
import { BellIcon, BellOffIcon, PlayIcon } from "@envoyos/ui/icons"
import { cn } from "@envoyos/ui/lib/cn"
import { toast } from "@envoyos/ui/toast"

import { copyText } from "../../docs/clipboard.ts"
import { ConfirmDialog } from "../../docs/confirm-dialog.tsx"
import { Preview, PropsTable, Section } from "../../docs/kit.tsx"
import { ICONS } from "../../docs/overlays-icons.tsx"
import { avatar, TEAM } from "../../docs/samples/team.ts"
import type { PageMeta } from "../../registry.ts"

export const meta: PageMeta = {
  title: "Context menu",
  group: "Menus",
  order: 2,
  lead: "A menu opened by right-click or long-press.",
  uses: ["@ui-sdk/react/menu"]
}

const PLAY = <PlayIcon aria-hidden="true" />

const PROPS = [
  {
    name: "disabled",
    type: "boolean",
    default: "false",
    description: "On ContextMenuTrigger: leave the browser's own menu in place."
  },
  {
    name: "payload",
    type: "unknown",
    description: "On ContextMenuTrigger: data for the menu, like the row it belongs to."
  },
  {
    name: "tone",
    type: "\"theme\" | \"dark\"",
    default: "\"theme\"",
    description: "On ContextMenuContent: \"dark\" keeps it dark in both themes."
  }
] as const

const MEMBERS = TEAM.slice(0, 4)

function ProjectCard() {
  const [notifications, setNotifications] = useState(true)
  const [paused, setPaused] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const run = useCallback(async (value: string) => {
    if (value === "task") {
      toast.success("Created a task in Website")
    }
    if (value === "copy") {
      await copyText(
        "https://app.example.com/p/website",
        () => toast.success("Link copied", { description: "app.example.com/p/website" })
      )
    }
    if (value === "invite") {
      await copyText(
        "https://app.example.com/join/7Hq2",
        () => toast.success("Invite link copied", { description: "It works for 7 days." })
      )
    }
    if (value === "qr") {
      toast("Showing the QR code for Website")
    }
    if (value === "open") {
      toast("Opened Website in a new tab")
    }
    if (value === "pause") {
      setPaused(!paused)
      toast(paused ? "Website resumed" : "Website paused")
    }
    if (value === "delete") {
      setConfirming(true)
    }
  }, [paused])
  const remove = useCallback(() => toast.success("Deleted Website"), [])

  return (
    <>
      <ContextMenu onAction={run}>
        <ContextMenuTrigger
          aria-label="Website, right-click for actions"
          className={cn(
            "flex h-[180px] w-[300px] flex-col justify-between rounded-[22px] p-[18px] text-white shadow-raised transition-colors",
            paused ? "bg-fg-muted" : "bg-accent-solid"
          )}
        >
          <span className="flex items-center justify-between">
            <span className="grid size-7 place-items-center rounded-full bg-white/20">
              {notifications ?
                <BellIcon aria-label="Notifications on" className="size-4" /> :
                <BellOffIcon aria-label="Notifications off" className="size-4" />}
            </span>
            <span className="rounded-full bg-white/20 px-2.5 py-1 text-[12px] font-semibold">
              {paused ? "Paused" : "Active"}
            </span>
          </span>
          <span className="flex items-end justify-between">
            <span className="font-display text-[26px] leading-none font-semibold tracking-[-0.02em]">
              Website
            </span>
            <span className="flex -space-x-1.5">
              {MEMBERS.map((member) => (
                <Avatar
                  key={member.username}
                  size="sm"
                  name={member.name}
                  src={avatar(member.username)}
                  className="ring-2 ring-white/30"
                />
              ))}
            </span>
          </span>
        </ContextMenuTrigger>
        <ContextMenuContent>
          <ContextMenuGroup>
            <ContextMenuLabel>Website</ContextMenuLabel>
            <ContextMenuItem value="task" icon={ICONS.plus} shortcut="mod+n">
              New task
            </ContextMenuItem>
            <ContextMenuItem value="copy" icon={ICONS.copy} shortcut="mod+c">
              Copy project link
            </ContextMenuItem>
            <ContextMenuSub>
              <ContextMenuSubTrigger icon={ICONS.share}>Share</ContextMenuSubTrigger>
              <ContextMenuSubContent>
                <ContextMenuItem value="invite" icon={ICONS.copy}>
                  Copy invite link
                </ContextMenuItem>
                <ContextMenuItem value="qr" icon={ICONS.qr}>
                  QR code
                </ContextMenuItem>
              </ContextMenuSubContent>
            </ContextMenuSub>
            <ContextMenuItem value="open" icon={ICONS.external}>
              Open in a new tab
            </ContextMenuItem>
          </ContextMenuGroup>
          <ContextMenuSeparator />
          <ContextMenuCheckboxItem
            value="notifications"
            checked={notifications}
            onCheckedChange={setNotifications}
          >
            Notifications
          </ContextMenuCheckboxItem>
          <ContextMenuItem value="pause" icon={paused ? PLAY : ICONS.pause}>
            {paused ? "Resume project" : "Pause project"}
          </ContextMenuItem>
          <ContextMenuItem value="delete" icon={ICONS.trash} destructive>
            Delete project
          </ContextMenuItem>
        </ContextMenuContent>
      </ContextMenu>
      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title="Delete the Website project?"
        description="Its tasks, files and history are deleted for good."
        onConfirm={remove}
      />
    </>
  )
}

export default function ContextMenuPage() {
  return (
    <>
      <Section title="Right-click a project">
        <Preview
          height="lg"
          code={`<ContextMenu onAction={run}>
  <ContextMenuTrigger>…card…</ContextMenuTrigger>
  <ContextMenuContent>
    <ContextMenuItem value="task" icon={<PlusIcon />}>New task</ContextMenuItem>
    <ContextMenuCheckboxItem value="notifications" checked={on} onCheckedChange={setOn}>Notifications</ContextMenuCheckboxItem>
    <ContextMenuItem value="delete" icon={<Trash2Icon />} destructive>Delete project</ContextMenuItem>
  </ContextMenuContent>
</ContextMenu>`}
        >
          <ProjectCard />
        </Preview>
      </Section>

      <Section title="Props">
        <PropsTable rows={PROPS} />
      </Section>
    </>
  )
}
