/**
 * Hover card example: links in a sentence that preview a project and a member above the text, with an arrow.
 * @stability unstable
 * @since 0.0.1
 */
import { Avatar } from "@envoyos/ui/avatar"
import { Badge } from "@envoyos/ui/badge"
import { HoverCard, HoverCardContent, HoverCardTrigger } from "@envoyos/ui/hover-card"
import { FolderIcon } from "@envoyos/ui/icons"

const CONTRIBUTORS = ["Ana Silva", "Tomás Reyes", "Mira Okafor", "Jonah Pierce", "Leila Haddad"]

/**
 * Links in a sentence that preview a project and a member above the text, with an arrow.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function WithArrow() {
  return (
    <div className="max-w-[420px] text-center text-[17px] leading-[26px] text-fg-muted">
      Tokens moved to the{" "}
      <HoverCard>
        <HoverCardTrigger href="#design-system">Design system</HoverCardTrigger>
        <HoverCardContent side="top" arrow className="w-[300px]">
          <div className="flex flex-col gap-3">
            <div className="flex items-center gap-2">
              <FolderIcon aria-hidden="true" className="size-4 text-icon" />
              <span className="font-semibold">Design system</span>
              <Badge size="sm" tone="live" className="ms-auto">
                Active
              </Badge>
            </div>
            <p className="text-sm text-fg-muted">Tokens and components shared by every product.</p>
            <div className="flex items-center justify-between">
              <span className="flex -space-x-1.5">
                {CONTRIBUTORS.map((name) => (
                  <Avatar key={name} size="xs" name={name} className="ring-2 ring-popover" />
                ))}
              </span>
              <span className="text-[13px] text-fg-subtle">8 members, updated 3d ago</span>
            </div>
          </div>
        </HoverCardContent>
      </HoverCard>{" "}
      project, reviewed by{" "}
      <HoverCard>
        <HoverCardTrigger href="#rafael">@rafael</HoverCardTrigger>
        <HoverCardContent side="top" arrow className="w-[260px]">
          <div className="flex items-center gap-3">
            <Avatar name="Rafael Costa" />
            <div className="min-w-0">
              <p className="font-semibold">Rafael Costa</p>
              <p className="text-sm text-fg-muted">Engineer, 9 tasks closed this week</p>
            </div>
          </div>
        </HoverCardContent>
      </HoverCard>.
    </div>
  )
}
