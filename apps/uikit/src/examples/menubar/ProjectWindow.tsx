/**
 * Menubar example: File, Edit, View and Help menus that drive a project view.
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
import { Badge } from "@envoyos/ui/badge"
import {
  BookOpenIcon,
  ClockIcon,
  ExternalLinkIcon,
  KeyboardIcon,
  PauseIcon,
  PlayIcon,
  PlusIcon,
  Trash2Icon
} from "@envoyos/ui/icons"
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

const RECENT = [
  { id: "website", name: "Website" },
  { id: "mobile", name: "Mobile app" },
  { id: "billing", name: "Billing" }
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

const copy = (value: string, copied: string) => {
  navigator.clipboard.writeText(value).then(
    () => toast.success(copied),
    () => toast.error("Couldn’t copy", { description: "Allow clipboard access and try again." })
  )
}

/**
 * File, Edit, View and Help menus that drive a project view.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function ProjectWindow() {
  const [project, setProject] = useState("Website")

  const [layout, setLayout] = useState<Layout>("list")

  const [showCompleted, setShowCompleted] = useState(true)

  const [paused, setPaused] = useState(false)

  const [confirmingDelete, setConfirmingDelete] = useState(false)

  const runAction = (value: string) => {
    const recent = RECENT.find((item) => item.id === value)
    if (recent) {
      setProject(recent.name)
      return
    }

    if (value === "new") {
      setProject("Untitled project")
      toast.success("Created Untitled project")
    }
    if (value === "tab") toast(`Opened ${project} in a new tab`)
    if (value === "copy") copy(project, `Copied “${project}”`)
    if (value === "link") copy("https://app.example.com/p/website", "Project link copied")
    if (value === "pause") {
      setPaused(!paused)
      toast(paused ? `${project} resumed` : `${project} paused`)
    }
    if (value === "delete") setConfirmingDelete(true)
    if (value === "shortcuts") toast("Opened keyboard shortcuts")
    if (value === "docs") toast("Opened the documentation")
  }

  const changeLayout = (value: string | null) => {
    if (isLayout(value)) setLayout(value)
  }

  const deleteProject = () => {
    toast.success(`Deleted ${project}`)
    setProject("Website")
  }

  const tasks = TASKS.filter((task) => showCompleted || task.stage !== "Done")

  return (
    <div className="flex w-full max-w-[520px] flex-col gap-3">
      <Menubar>
        <MenubarMenu onAction={runAction}>
          <MenubarTrigger>File</MenubarTrigger>
          <MenubarContent align="start">
            <MenubarItem value="new" icon={<PlusIcon aria-hidden="true" />} shortcut="mod+n">
              New project
            </MenubarItem>
            <MenubarSub>
              <MenubarSubTrigger icon={<ClockIcon aria-hidden="true" />}>Open recent</MenubarSubTrigger>
              <MenubarSubContent>
                {RECENT.map((item) => (
                  <MenubarItem key={item.id} value={item.id}>
                    {item.name}
                  </MenubarItem>
                ))}
              </MenubarSubContent>
            </MenubarSub>
            <MenubarSeparator />
            <MenubarItem value="tab" icon={<ExternalLinkIcon aria-hidden="true" />}>
              Open in a new tab
            </MenubarItem>
          </MenubarContent>
        </MenubarMenu>
        <MenubarMenu onAction={runAction}>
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
            <MenubarItem
              value="pause"
              icon={paused ? <PlayIcon aria-hidden="true" /> : <PauseIcon aria-hidden="true" />}
            >
              {paused ? "Resume project" : "Pause project"}
            </MenubarItem>
            <MenubarItem value="delete" icon={<Trash2Icon aria-hidden="true" />} destructive>
              Delete project
            </MenubarItem>
          </MenubarContent>
        </MenubarMenu>
        <MenubarMenu>
          <MenubarTrigger>View</MenubarTrigger>
          <MenubarContent align="start">
            <MenubarCheckboxItem value="completed" checked={showCompleted} onCheckedChange={setShowCompleted}>
              Completed tasks
            </MenubarCheckboxItem>
            <MenubarSeparator />
            <MenubarRadioGroup value={layout} onValueChange={changeLayout}>
              <MenubarRadioItem value="list">List</MenubarRadioItem>
              <MenubarRadioItem value="board">Board</MenubarRadioItem>
            </MenubarRadioGroup>
          </MenubarContent>
        </MenubarMenu>
        <MenubarMenu onAction={runAction}>
          <MenubarTrigger>Help</MenubarTrigger>
          <MenubarContent align="start">
            <MenubarItem value="shortcuts" icon={<KeyboardIcon aria-hidden="true" />} shortcut="?">
              Keyboard shortcuts
            </MenubarItem>
            <MenubarItem value="docs" icon={<BookOpenIcon aria-hidden="true" />}>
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
              {STAGES.filter((stage) => showCompleted || stage !== "Done").map((stage) => (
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

      <AlertDialog open={confirmingDelete} onOpenChange={setConfirmingDelete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {project}?</AlertDialogTitle>
            <AlertDialogDescription>Its tasks and files are deleted for good.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction action={deleteProject}>Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
