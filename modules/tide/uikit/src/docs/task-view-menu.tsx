import { useCallback, useMemo, useState } from "react"

import { Avatar } from "@envoyos/tide-ui/avatar"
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
} from "@envoyos/tide-ui/dropdown-menu"
import { CircleCheckIcon, CircleIcon, MessageSquareIcon, SlidersHorizontalIcon } from "lucide-react"

import { avatar } from "./samples/team.ts"

const TASKS = [
  { id: 1, title: "Write the launch email", done: true, assignee: "rauchg", comments: 4 },
  { id: 2, title: "Fix the pricing table on mobile", done: false, assignee: "leerob", comments: 9 },
  { id: 3, title: "Review the onboarding copy", done: false, assignee: "rauchg", comments: 2 },
  { id: 4, title: "Record the product demo", done: true, assignee: "shadcn", comments: 0 },
  { id: 5, title: "Ship dark mode for charts", done: false, assignee: "rauchg", comments: 6 }
] as const

const SORTS = { newest: "Newest", oldest: "Oldest", active: "Most active" } as const

type Sort = keyof typeof SORTS

const isSort = (value: string | null): value is Sort => value !== null && value in SORTS

/** A task list that its View menu really filters and sorts, for the dropdown page. */
export function TaskViewMenu() {
  const [completed, setCompleted] = useState(true)
  const [comments, setComments] = useState(true)
  const [mine, setMine] = useState(false)
  const [sort, setSort] = useState<Sort>("newest")
  const changeSort = useCallback((value: string | null) => {
    if (isSort(value)) {
      setSort(value)
    }
  }, [])
  const tasks = useMemo(() => {
    const shown = TASKS.filter((task) => (completed || !task.done) && (!mine || task.assignee === "rauchg"))
    if (sort === "oldest") {
      return shown
    }
    return sort === "active" ? shown.toSorted((a, b) => b.comments - a.comments) : shown.toReversed()
  }, [completed, mine, sort])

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
              <DropdownMenuCheckboxItem value="completed" checked={completed} onCheckedChange={setCompleted}>
                Completed
              </DropdownMenuCheckboxItem>
              <DropdownMenuCheckboxItem value="comments" checked={comments} onCheckedChange={setComments}>
                Comments
              </DropdownMenuCheckboxItem>
              <DropdownMenuCheckboxItem value="assigned" checked={mine} onCheckedChange={setMine}>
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
            {comments && task.comments > 0 ?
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
              src={avatar(task.assignee)}
              className={comments && task.comments > 0 ? "shrink-0" : "ms-auto shrink-0"}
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
