/**
 * Dropdown menu example: a View menu whose checkboxes and radios filter and sort a task list.
 * @stability unstable
 * @since 0.0.1
 */
import { useState } from "react"

import { Avatar } from "@envoyos/ui/avatar"
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from "@envoyos/ui/dropdown-menu"
import { CircleCheckIcon, CircleIcon, MessageSquareIcon, SlidersHorizontalIcon } from "@envoyos/ui/icons"

const ME = "Ana Silva"

const TASKS = [
  { id: 1, title: "Write the launch email", done: true, assignee: "Ana Silva", comments: 4 },
  { id: 2, title: "Fix the pricing table on mobile", done: false, assignee: "Tomás Reyes", comments: 9 },
  { id: 3, title: "Review the onboarding copy", done: false, assignee: "Ana Silva", comments: 2 },
  { id: 4, title: "Record the product demo", done: true, assignee: "Mira Okafor", comments: 0 },
  { id: 5, title: "Ship dark mode for charts", done: false, assignee: "Ana Silva", comments: 6 }
] as const

const SORTS = { newest: "Newest", oldest: "Oldest", active: "Most active" } as const

type Sort = keyof typeof SORTS

const isSort = (value: string | null): value is Sort => value !== null && value in SORTS

// The fixture is listed oldest first.
const sortTasks = (tasks: ReadonlyArray<(typeof TASKS)[number]>, sort: Sort) => {
  if (sort === "oldest") return tasks
  if (sort === "active") return tasks.toSorted((a, b) => b.comments - a.comments)

  return tasks.toReversed()
}

/**
 * A View menu whose checkboxes and radios filter and sort a task list.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function CheckboxesAndRadios() {
  const [showCompleted, setShowCompleted] = useState(true)

  const [showComments, setShowComments] = useState(true)

  const [onlyMine, setOnlyMine] = useState(false)

  const [sort, setSort] = useState<Sort>("newest")

  const changeSort = (value: string | null) => {
    if (isSort(value)) setSort(value)
  }

  const tasks = sortTasks(
    TASKS.filter((task) => (showCompleted || !task.done) && (!onlyMine || task.assignee === ME)),
    sort
  )

  return (
    <div className="flex w-full max-w-[400px] flex-col gap-3">
      <div className="flex items-center justify-between">
        <span className="text-[15px] font-semibold">Tasks</span>
        <DropdownMenu>
          <DropdownMenuTrigger variant="outline">
            <SlidersHorizontalIcon aria-hidden="true" />
            View
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuGroup>
              <DropdownMenuLabel>Show</DropdownMenuLabel>
              <DropdownMenuCheckboxItem value="completed" checked={showCompleted} onCheckedChange={setShowCompleted}>
                Completed
              </DropdownMenuCheckboxItem>
              <DropdownMenuCheckboxItem value="comments" checked={showComments} onCheckedChange={setShowComments}>
                Comments
              </DropdownMenuCheckboxItem>
              <DropdownMenuCheckboxItem value="assigned" checked={onlyMine} onCheckedChange={setOnlyMine}>
                Assigned to me
              </DropdownMenuCheckboxItem>
              <DropdownMenuCheckboxItem value="archived" disabled>
                Archived
              </DropdownMenuCheckboxItem>
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuRadioGroup value={sort} onValueChange={changeSort}>
              <DropdownMenuLabel>Sort by</DropdownMenuLabel>
              <DropdownMenuRadioItem value="newest">Newest</DropdownMenuRadioItem>
              <DropdownMenuRadioItem value="oldest">Oldest</DropdownMenuRadioItem>
              <DropdownMenuRadioItem value="active">Most active</DropdownMenuRadioItem>
            </DropdownMenuRadioGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      <ul className="overflow-hidden rounded-xl bg-bg shadow-card">
        {tasks.map((task) => (
          <li
            key={task.id}
            className="flex h-12 items-center gap-3 px-4 text-sm [&+&]:shadow-[inset_0_1px_0_var(--color-hairline)]"
          >
            {task.done ?
              <CircleCheckIcon aria-label="Done" className="size-4 shrink-0 text-accent" /> :
              <CircleIcon aria-label="Open" className="size-4 shrink-0 text-icon" />}
            <span className={task.done ? "truncate text-fg-muted line-through" : "truncate font-medium"}>
              {task.title}
            </span>
            {showComments && task.comments > 0 ?
              (
                <span className="ms-auto flex shrink-0 items-center gap-1 text-[13px] text-fg-subtle tabular">
                  <MessageSquareIcon aria-hidden="true" className="size-3.5" />
                  {task.comments}
                </span>
              ) :
              null}
            <Avatar
              size="xs"
              name={task.assignee}
              className={showComments && task.comments > 0 ? "shrink-0" : "ms-auto shrink-0"}
            />
          </li>
        ))}
        {tasks.length === 0 ?
          <li className="flex h-12 items-center justify-center text-sm text-fg-muted">No tasks to show</li> :
          null}
      </ul>
      <span className="text-[13px] text-fg-subtle">
        {tasks.length} tasks, sorted by {SORTS[sort].toLowerCase()}
      </span>
    </div>
  )
}
