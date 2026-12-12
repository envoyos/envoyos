import { useCallback, useState } from "react"

import { Badge } from "@envoyos/ui/badge"
import { BookOpenIcon, ClockIcon, KeyboardIcon, PlayIcon } from "@envoyos/ui/icons"
import {
  Menubar,
  MenubarCheckboxItem,
  MenubarContent,
  MenubarItem,
  MenubarMenu,
  MenubarRadioGroup,
  MenubarRadioItem,
  MenubarSeparator,
  MenubarSub,
  MenubarSubContent,
  MenubarSubTrigger,
  MenubarTrigger
} from "@envoyos/ui/menubar"
import { toast } from "@envoyos/ui/toast"

import { copyText } from "../../docs/clipboard.ts"
import { ConfirmDialog } from "../../docs/confirm-dialog.tsx"
import { Preview, PropsTable, Section } from "../../docs/kit.tsx"
import { ICONS } from "../../docs/overlays-icons.tsx"
import { PROJECTS } from "../../docs/samples/team.ts"
import type { PageMeta } from "../../registry.ts"

export const meta: PageMeta = {
  title: "Menubar",
  group: "Menus",
  order: 3,
  lead: "A row of menus, navigated with arrow keys.",
  uses: ["@ui-sdk/react/menubar", "@ui-sdk/react/menu"]
}

const RECENT = PROJECTS.slice(0, 3)

const CLOCK = <ClockIcon aria-hidden="true" />
const PLAY = <PlayIcon aria-hidden="true" />
const KEYBOARD = <KeyboardIcon aria-hidden="true" />
const BOOK = <BookOpenIcon aria-hidden="true" />

const PROPS = [
  {
    name: "orientation",
    type: "\"horizontal\" | \"vertical\"",
    default: "\"horizontal\"",
    description: "Which arrow keys move between menus."
  },
  {
    name: "loop",
    type: "boolean",
    default: "true",
    description: "Wrap from the last menu to the first."
  },
  { name: "disabled", type: "boolean", default: "false", description: "Disable every trigger." }
] as const

const TASKS = [
  { title: "Draft the pricing page", stage: "Todo" },
  { title: "Fix the footer links", stage: "Doing" },
  { title: "Add the changelog feed", stage: "Doing" },
  { title: "Ship the new header", stage: "Done" },
  { title: "Compress hero images", stage: "Done" }
] as const

const STAGES = ["Todo", "Doing", "Done"] as const

type Layout = "list" | "board"

const isLayout = (value: string | null): value is Layout => value === "list" || value === "board"

function ProjectWindow() {
  const [project, setProject] = useState("Website")
  const [layout, setLayout] = useState<Layout>("list")
  const [completed, setCompleted] = useState(true)
  const [paused, setPaused] = useState(false)
  const [confirming, setConfirming] = useState(false)

  const run = useCallback(async (value: string) => {
    const recent = RECENT.find((item) => item.id === value)
    if (recent) {
      setProject(recent.name)
      return
    }
    if (value === "new") {
      setProject("Untitled project")
      toast.success("Created Untitled project")
    }
    if (value === "tab") {
      toast(`Opened ${project} in a new tab`)
    }
    if (value === "copy") {
      await copyText(project, () => toast.success(`Copied “${project}”`))
    }
    if (value === "link") {
      await copyText(
        "https://app.example.com/p/website",
        () => toast.success("Link copied", { description: "app.example.com/p/website" })
      )
    }
    if (value === "pause") {
      setPaused(!paused)
      toast(paused ? `${project} resumed` : `${project} paused`)
    }
    if (value === "delete") {
      setConfirming(true)
    }
    if (value === "shortcuts") {
      toast("Opened keyboard shortcuts")
    }
    if (value === "docs") {
      toast("Opened the documentation")
    }
  }, [paused, project])
  const changeLayout = useCallback((value: string | null) => {
    if (isLayout(value)) {
      setLayout(value)
    }
  }, [])
  const remove = useCallback(() => {
    toast.success(`Deleted ${project}`)
    setProject("Website")
  }, [project])
  const tasks = TASKS.filter((task) => completed || task.stage !== "Done")

  return (
    <div className="flex w-full max-w-[520px] flex-col gap-3">
      <Menubar>
        <MenubarMenu onAction={run}>
          <MenubarTrigger>File</MenubarTrigger>
          <MenubarContent align="start">
            <MenubarItem value="new" icon={ICONS.plus} shortcut="mod+n">
              New project
            </MenubarItem>
            <MenubarSub>
              <MenubarSubTrigger icon={CLOCK}>Open recent</MenubarSubTrigger>
              <MenubarSubContent>
                {RECENT.map((item) => (
                  <MenubarItem key={item.id} value={item.id}>
                    {item.name}
                  </MenubarItem>
                ))}
              </MenubarSubContent>
            </MenubarSub>
            <MenubarSeparator />
            <MenubarItem value="tab" icon={ICONS.external}>
              Open in a new tab
            </MenubarItem>
          </MenubarContent>
        </MenubarMenu>
        <MenubarMenu onAction={run}>
          <MenubarTrigger>Edit</MenubarTrigger>
          <MenubarContent align="start">
            <MenubarItem value="copy" shortcut="mod+c">
              Copy
            </MenubarItem>
            <MenubarItem value="link" shortcut="mod+shift+c">
              Copy project link
            </MenubarItem>
            <MenubarItem shortcut="mod+v" disabled>
              Paste
            </MenubarItem>
            <MenubarSeparator />
            <MenubarItem value="pause" icon={paused ? PLAY : ICONS.pause}>
              {paused ? "Resume project" : "Pause project"}
            </MenubarItem>
            <MenubarItem value="delete" icon={ICONS.trash} destructive>
              Delete project
            </MenubarItem>
          </MenubarContent>
        </MenubarMenu>
        <MenubarMenu>
          <MenubarTrigger>View</MenubarTrigger>
          <MenubarContent align="start">
            <MenubarCheckboxItem value="completed" checked={completed} onCheckedChange={setCompleted}>
              Completed tasks
            </MenubarCheckboxItem>
            <MenubarSeparator />
            <MenubarRadioGroup value={layout} onValueChange={changeLayout}>
              <MenubarRadioItem value="list">List</MenubarRadioItem>
              <MenubarRadioItem value="board">Board</MenubarRadioItem>
            </MenubarRadioGroup>
          </MenubarContent>
        </MenubarMenu>
        <MenubarMenu onAction={run}>
          <MenubarTrigger>Help</MenubarTrigger>
          <MenubarContent align="start">
            <MenubarItem value="shortcuts" icon={KEYBOARD} shortcut="?">
              Keyboard shortcuts
            </MenubarItem>
            <MenubarItem value="docs" icon={BOOK}>
              Documentation
            </MenubarItem>
          </MenubarContent>
        </MenubarMenu>
      </Menubar>

      <div className="flex flex-col gap-3 rounded-xl bg-bg-2 p-4 shadow-hairline">
        <div className="flex items-center gap-2">
          <span className="text-[15px] font-semibold">{project}</span>
          <Badge size="sm" tone={paused ? "paused" : "live"}>
            {paused ? "Paused" : "Active"}
          </Badge>
          <span className="ms-auto text-[13px] text-fg-subtle tabular">{tasks.length} tasks</span>
        </div>
        {layout === "list" ?
          (
            <ul className="overflow-hidden rounded-lg bg-bg shadow-hairline">
              {tasks.map((task) => (
                <li
                  key={task.title}
                  className="flex h-10 items-center justify-between gap-3 px-3 text-sm [&+&]:shadow-[inset_0_1px_0_var(--color-hairline)]"
                >
                  <span className="truncate font-medium">{task.title}</span>
                  <span className="shrink-0 text-[13px] text-fg-subtle">{task.stage}</span>
                </li>
              ))}
            </ul>
          ) :
          (
            <div className="grid grid-cols-3 gap-2">
              {STAGES.filter((stage) => completed || stage !== "Done").map((stage) => (
                <div key={stage} className="flex flex-col gap-1.5">
                  <span className="text-[12px] font-medium text-fg-subtle">{stage}</span>
                  {tasks.filter((task) => task.stage === stage).map((task) => (
                    <span key={task.title} className="rounded-md bg-bg p-2 text-[13px] font-medium shadow-hairline">
                      {task.title}
                    </span>
                  ))}
                </div>
              ))}
            </div>
          )}
      </div>

      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title={`Delete ${project}?`}
        description="Its tasks and files are deleted for good."
        onConfirm={remove}
      />
    </div>
  )
}

export default function MenubarPage() {
  return (
    <>
      <Section title="Basic">
        <Preview
          code={`<Menubar>
  <MenubarMenu onAction={run}>
    <MenubarTrigger>File</MenubarTrigger>
    <MenubarContent>
      <MenubarItem value="new" shortcut="mod+n">New project</MenubarItem>
      …
    </MenubarContent>
  </MenubarMenu>
  <MenubarMenu>
    <MenubarTrigger>View</MenubarTrigger>
    <MenubarContent>
      <MenubarRadioGroup value={layout} onValueChange={setLayout}>…</MenubarRadioGroup>
    </MenubarContent>
  </MenubarMenu>
</Menubar>`}
          height="xl"
          className="items-start"
        >
          <ProjectWindow />
        </Preview>
      </Section>

      <Section title="Props">
        <PropsTable rows={PROPS} />
      </Section>
    </>
  )
}
