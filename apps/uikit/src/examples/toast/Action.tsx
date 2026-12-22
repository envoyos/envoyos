/**
 * Toast example: archiving a task shows a toast whose Undo puts it back in place.
 * @stability unstable
 * @since 0.0.1
 */
import { useState } from "react"

import { Button } from "@envoyos/ui/button"
import { ArchiveIcon, CircleDotIcon, RotateCcwIcon } from "@envoyos/ui/icons"
import { toast } from "@envoyos/ui/toast"

const TASKS = [
  { id: "t1", title: "Fix the pricing table on mobile", project: "Website" },
  { id: "t2", title: "Write the 2.0 release notes", project: "Docs" },
  { id: "t3", title: "Rotate the staging API keys", project: "Billing" }
]

/**
 * Archiving a task shows a toast whose Undo puts it back in place.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Action() {
  const [tasks, setTasks] = useState(TASKS)

  const archive = (task: (typeof TASKS)[number]) => {
    setTasks((list) => list.filter((item) => item.id !== task.id))
    toast("Task archived", {
      description: task.title,
      action: {
        label: "Undo",
        // Back in its original place, among whatever is still listed.
        onAction: () => setTasks((list) => TASKS.filter((item) => item === task || list.includes(item)))
      }
    })
  }

  return (
    <div className="flex w-full max-w-[440px] flex-col gap-3">
      <ul className="overflow-hidden rounded-xl bg-bg shadow-hairline">
        {tasks.map((task) => (
          <li
            key={task.id}
            className="flex h-14 items-center gap-3 px-4 [&+&]:shadow-[inset_0_1px_0_var(--color-hairline)]"
          >
            <CircleDotIcon aria-hidden="true" className="size-4 shrink-0 text-icon" />
            <span className="min-w-0 flex-1 truncate font-medium">{task.title}</span>
            <span className="shrink-0 text-sm text-fg-muted">{task.project}</span>
            <Button variant="ghost" size="icon" aria-label={`Archive ${task.title}`} onClick={() => archive(task)}>
              <ArchiveIcon aria-hidden="true" />
            </Button>
          </li>
        ))}
        {tasks.length === 0
          ? <li className="flex h-14 items-center justify-center text-fg-muted">All caught up</li>
          : null}
      </ul>
      {tasks.length < TASKS.length ?
        (
          <Button variant="ghost" className="self-center" onClick={() => setTasks(TASKS)}>
            <RotateCcwIcon aria-hidden="true" />
            Reset
          </Button>
        ) :
        null}
    </div>
  )
}
