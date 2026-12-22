/**
 * Card example: a project card with a menu, progress and its members.
 * @stability unstable
 * @since 0.0.1
 */
import { useState } from "react"

import { Avatar, AvatarGroup } from "@envoyos/ui/avatar"
import { Badge } from "@envoyos/ui/badge"
import { Button } from "@envoyos/ui/button"
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@envoyos/ui/card"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from "@envoyos/ui/dropdown-menu"
import { ArchiveIcon, CircleCheckIcon, ClockIcon, CopyIcon, EllipsisIcon, FolderIcon } from "@envoyos/ui/icons"
import { Progress } from "@envoyos/ui/progress"
import { toast } from "@envoyos/ui/toast"

const MEMBERS = ["Ana Silva", "Tomás Reyes", "Mira Okafor", "Jonah Pierce", "Leila Haddad", "Kenji Watanabe"] as const

const TASKS = 48

/**
 * A project card with a menu, progress and its members.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Project() {
  const [archived, setArchived] = useState(false)
  const [done, setDone] = useState(34)

  const toggleArchive = () => {
    setArchived(!archived)
    toast(archived ? "Website restored" : "Website archived")
  }

  return (
    <Card className="w-full max-w-[380px]">
      <CardHeader className="flex-row items-start gap-3">
        <Avatar name="Website" shape="square" color="#7c3aed" />
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <CardTitle>Website</CardTitle>
          <CardDescription>Marketing site and docs</CardDescription>
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger variant="ghost" size="icon" aria-label="Website actions" className="-mt-1 -mr-2">
            <EllipsisIcon aria-hidden="true" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem
              icon={<FolderIcon aria-hidden="true" />}
              onSelect={() => toast("Rename is a demo", { description: "Website keeps its name" })}
            >
              Rename
            </DropdownMenuItem>
            <DropdownMenuItem
              icon={<CopyIcon aria-hidden="true" />}
              onSelect={() => toast.success("Duplicated as Website copy")}
            >
              Duplicate
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem icon={<ArchiveIcon aria-hidden="true" />} onSelect={toggleArchive}>
              {archived ? "Restore" : "Archive"}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <Progress value={done} max={TASKS} label={`${done} of ${TASKS} tasks`} showValue />
        <div className="flex items-center justify-between gap-3">
          <AvatarGroup max={4} size="sm">
            {MEMBERS.map((name) => <Avatar key={name} name={name} size="sm" />)}
          </AvatarGroup>
          {archived ?
            <Badge tone="neutral">Archived</Badge> :
            (
              <span className="flex items-center gap-1.5 text-sm text-fg-muted">
                <ClockIcon aria-hidden="true" className="size-4 text-icon" />
                Due Dec 20
              </span>
            )}
        </div>
      </CardContent>
      <CardFooter className="border-t border-hairline pt-4">
        <Button
          variant="secondary"
          block
          onClick={() => setDone((value) => Math.min(value + 1, TASKS))}
          disabled={archived || done === TASKS}
        >
          <CircleCheckIcon aria-hidden="true" />
          Complete a task
        </Button>
      </CardFooter>
    </Card>
  )
}
