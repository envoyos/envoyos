import { useCallback, useState } from "react"

import { Avatar } from "@envoyos/tide-ui/avatar"
import { Badge } from "@envoyos/tide-ui/badge"
import { Button } from "@envoyos/tide-ui/button"
import {
  Drawer,
  DrawerBody,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHandle,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger
} from "@envoyos/tide-ui/drawer"
import { Switch } from "@envoyos/tide-ui/switch"
import { toast } from "@envoyos/tide-ui/toast"
import { ActivityIcon, CheckIcon, FolderIcon, RefreshCwIcon, SettingsIcon, UsersIcon } from "lucide-react"

import { Preview, PropsTable, Section } from "../../docs/kit.tsx"
import { avatar, PROJECTS, TEAM } from "../../docs/samples/team.ts"
import type { PageMeta } from "../../registry.ts"

export const meta: PageMeta = {
  title: "Drawer",
  group: "Overlays",
  order: 3,
  lead: "A sheet that slides in from an edge and rests at snap points.",
  uses: ["@ui-sdk/react/drawer"]
}

const SNAP_POINTS = [0.45, 1]

type Setting = "notifications" | "archive" | "sync"

const SETTINGS: ReadonlyArray<{ readonly key: Setting; readonly label: string; readonly hint: string }> = [
  { key: "notifications", label: "Daily summary", hint: "An email at 9:00 each morning" },
  { key: "archive", label: "Auto archive", hint: "Closed tasks after 90 days" },
  { key: "sync", label: "Sync", hint: "Mirror changes to GitHub" }
]

const STARTING: Record<Setting, boolean> = { notifications: true, archive: false, sync: true }

function SettingsDrawer() {
  const [settings, setSettings] = useState(STARTING)
  const toggle = useCallback((key: Setting, on: boolean) => setSettings((current) => ({ ...current, [key]: on })), [])
  const done = useCallback(() => {
    const on = SETTINGS.filter((setting) => settings[setting.key]).length
    toast.success("Settings saved", { description: `${on} of ${SETTINGS.length} turned on for Website.` })
  }, [settings])
  return (
    <Drawer>
      <DrawerTrigger>
        <SettingsIcon aria-hidden="true" />
        Settings
      </DrawerTrigger>
      <DrawerContent>
        <DrawerHeader className="text-center">
          <DrawerTitle>Website settings</DrawerTitle>
          <DrawerDescription>Changes apply to everyone on the project.</DrawerDescription>
        </DrawerHeader>
        <DrawerBody>
          <ul className="overflow-hidden rounded-xl shadow-hairline">
            {SETTINGS.map((setting) => (
              <SettingRow
                key={setting.key}
                setting={setting.key}
                label={setting.label}
                hint={setting.hint}
                on={settings[setting.key]}
                onToggle={toggle}
              />
            ))}
          </ul>
        </DrawerBody>
        <DrawerFooter>
          <DrawerClose variant="primary" action={done}>Done</DrawerClose>
        </DrawerFooter>
      </DrawerContent>
    </Drawer>
  )
}

function SettingRow({
  setting,
  label,
  hint,
  on,
  onToggle
}: {
  readonly setting: Setting
  readonly label: string
  readonly hint: string
  readonly on: boolean
  readonly onToggle: (key: Setting, on: boolean) => void
}) {
  const change = useCallback((checked: boolean) => onToggle(setting, checked), [onToggle, setting])
  return (
    <li className="flex min-h-16 items-center gap-3 px-4 py-2.5 [&+&]:shadow-[inset_0_1px_0_var(--color-hairline)]">
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="font-medium">{label}</span>
        <span className="text-sm text-fg-muted">{hint}</span>
      </div>
      <Switch checked={on} onCheckedChange={change} aria-label={label} />
    </li>
  )
}

function ProjectSwitcher() {
  const [current, setCurrent] = useState(PROJECTS[0]?.name ?? "Website")
  return (
    <Drawer side="left" preventEdgeSwipe>
      <DrawerTrigger>
        <FolderIcon aria-hidden="true" />
        {current}
      </DrawerTrigger>
      <DrawerContent showClose>
        <DrawerHeader className="pt-6">
          <DrawerTitle>Projects</DrawerTitle>
          <DrawerDescription>Switch the project you're working in.</DrawerDescription>
        </DrawerHeader>
        <DrawerBody>
          <ul className="flex flex-col gap-1">
            {PROJECTS.map((project) => (
              <li key={project.id}>
                <ProjectChoice
                  name={project.name}
                  description={project.description}
                  current={project.name === current}
                  onChoose={setCurrent}
                />
              </li>
            ))}
          </ul>
        </DrawerBody>
      </DrawerContent>
    </Drawer>
  )
}

function ProjectChoice({
  name,
  description,
  current,
  onChoose
}: {
  readonly name: string
  readonly description: string
  readonly current: boolean
  readonly onChoose: (name: string) => void
}) {
  const choose = useCallback(() => onChoose(name), [name, onChoose])
  return (
    <DrawerClose
      variant="ghost"
      size="md"
      action={choose}
      aria-current={current || undefined}
      className="h-auto justify-start py-2.5 text-start"
    >
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate">{name}</span>
        <span className="truncate text-sm font-normal text-fg-muted">{description}</span>
      </span>
      {current ? <CheckIcon aria-hidden="true" className="text-accent" /> : null}
    </DrawerClose>
  )
}

const ACTIVITY = [
  { member: TEAM[2], action: "commented on Fix the pricing table", when: "4m" },
  { member: TEAM[4], action: "merged Add dark mode to docs", when: "1h" },
  { member: TEAM[6], action: "opened Update the changelog", when: "3h" },
  { member: TEAM[9], action: "closed Broken link on the home page", when: "Yesterday" },
  { member: TEAM[10], action: "deployed to production", when: "2d" }
]

function ActivityDrawer() {
  return (
    <Drawer side="right" preventEdgeSwipe>
      <DrawerTrigger>
        <ActivityIcon aria-hidden="true" />
        Activity
      </DrawerTrigger>
      <DrawerContent showClose>
        <DrawerHeader className="pt-6">
          <DrawerTitle>Activity</DrawerTitle>
          <DrawerDescription>The last 7 days in Website.</DrawerDescription>
        </DrawerHeader>
        <DrawerBody>
          <ul className="flex flex-col gap-4">
            {ACTIVITY.map(({ member, action, when }) =>
              member ?
                (
                  <li key={member.username} className="flex items-start gap-3 text-[15px]">
                    <Avatar name={member.name} src={avatar(member.username)} size="sm" />
                    <p className="min-w-0 flex-1 text-pretty">
                      <span className="font-medium">{member.name}</span> {action}
                    </p>
                    <span className="shrink-0 text-sm text-fg-subtle">{when}</span>
                  </li>
                ) :
                null
            )}
          </ul>
        </DrawerBody>
        <DrawerFooter>
          <DrawerClose>Close</DrawerClose>
        </DrawerFooter>
      </DrawerContent>
    </Drawer>
  )
}

function SyncDrawer() {
  const [paused, setPaused] = useState(true)
  const resume = useCallback(() => {
    setPaused(false)
    toast.success("Sync resumed", { description: "12 queued changes are on their way." })
  }, [])
  const pause = useCallback(() => setPaused(true), [])
  if (!paused) {
    return (
      <span className="inline-flex items-center gap-2">
        <Badge tone="live" dot="pulse">Syncing</Badge>
        <Button variant="ghost" onClick={pause}>
          Pause sync
        </Button>
      </span>
    )
  }
  return (
    <Drawer side="top">
      <DrawerTrigger>
        <RefreshCwIcon aria-hidden="true" />
        Sync paused
      </DrawerTrigger>
      <DrawerContent>
        <DrawerHeader className="pt-8 text-center">
          <DrawerTitle>Sync paused</DrawerTitle>
          <DrawerDescription>12 changes you already made stay in the queue.</DrawerDescription>
        </DrawerHeader>
        <DrawerFooter>
          <DrawerClose variant="primary" action={resume}>Resume sync</DrawerClose>
          <DrawerClose variant="ghost">Not now</DrawerClose>
        </DrawerFooter>
      </DrawerContent>
    </Drawer>
  )
}

const PROPS = [
  {
    name: "side",
    type: "\"bottom\" | \"top\" | \"left\" | \"right\" | \"start\" | \"end\"",
    default: "\"bottom\"",
    description: "The edge it comes from."
  },
  {
    name: "snapPoints",
    type: "SnapPoint[]",
    description: "Where it can rest."
  },
  { name: "defaultSnapPoint", type: "SnapPoint", description: "Where it opens." },
  {
    name: "expandOnScroll",
    type: "boolean",
    default: "false",
    description: "Scrolling grows the sheet first."
  },
  {
    name: "modalAbove",
    type: "SnapPoint",
    description: "At or below it, the page stays usable."
  },
  {
    name: "grip",
    type: "boolean",
    default: "true",
    description: "On DrawerContent: the grab handle."
  },
  {
    name: "showClose",
    type: "boolean",
    default: "false",
    description: "On DrawerContent: a corner close button."
  }
] as const

export default function DrawerPage() {
  return (
    <>
      <Section title="Bottom sheet">
        <Preview
          code={`<Drawer>
  <DrawerTrigger><SettingsIcon /> Settings</DrawerTrigger>
  <DrawerContent>
    <DrawerHeader>
      <DrawerTitle>Website settings</DrawerTitle>
    </DrawerHeader>
    <DrawerBody>
      <Switch checked={sync} onCheckedChange={setSync} aria-label="Sync" />
    </DrawerBody>
    <DrawerFooter>
      <DrawerClose variant="primary" action={save}>Done</DrawerClose>
    </DrawerFooter>
  </DrawerContent>
</Drawer>`}
        >
          <SettingsDrawer />
        </Preview>
      </Section>

      <Section title="Snap points">
        <Preview
          code={`<Drawer snapPoints={[0.45, 1]} expandOnScroll>\n  <DrawerContent grip={false} className="h-[calc(100dvh-3rem)]">\n    <DrawerHandle aria-label="Resize" />\n    …`}
        >
          <Drawer snapPoints={SNAP_POINTS} expandOnScroll>
            <DrawerTrigger variant="outline">
              <UsersIcon aria-hidden="true" />
              {TEAM.length} members
            </DrawerTrigger>
            <DrawerContent grip={false} className="h-[calc(100dvh-3rem)]">
              <DrawerHandle aria-label="Resize" className="mt-1.5" />
              <DrawerHeader className="pt-2">
                <DrawerTitle>Team members</DrawerTitle>
                <DrawerDescription>Drag up or scroll to see everyone.</DrawerDescription>
              </DrawerHeader>
              <DrawerBody>
                <ul className="overflow-hidden rounded-xl shadow-hairline">
                  {TEAM.map((member) => (
                    <li
                      key={member.username}
                      className="flex h-16 items-center gap-3 px-4 [&+&]:shadow-[inset_0_1px_0_var(--color-hairline)]"
                    >
                      <Avatar name={member.name} src={avatar(member.username)} size="sm" />
                      <div className="flex min-w-0 flex-1 flex-col">
                        <span className="truncate font-medium">{member.name}</span>
                        <span className="truncate text-sm text-fg-muted">{member.email}</span>
                      </div>
                      <span className="shrink-0 text-sm text-fg-muted">{member.role}</span>
                    </li>
                  ))}
                </ul>
              </DrawerBody>
            </DrawerContent>
          </Drawer>
        </Preview>
      </Section>

      <Section title="Sides">
        <Preview
          code={`<Drawer side="left">…</Drawer>\n<Drawer side="right">…</Drawer>\n<Drawer side="top">…</Drawer>`}
        >
          <ProjectSwitcher />
          <ActivityDrawer />
          <SyncDrawer />
        </Preview>
      </Section>

      <Section title="Props">
        <PropsTable rows={PROPS} />
      </Section>
    </>
  )
}
