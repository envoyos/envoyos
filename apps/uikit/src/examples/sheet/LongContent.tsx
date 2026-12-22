/**
 * Sheet example: every member of a team, where only the body scrolls.
 * @stability unstable
 * @since 0.0.1
 */
import { Avatar } from "@envoyos/ui/avatar"
import { UsersIcon } from "@envoyos/ui/icons"
import {
  Sheet,
  SheetBody,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger
} from "@envoyos/ui/sheet"

const TEAM = [
  { name: "Ana Silva", role: "Owner" },
  { name: "Tomás Reyes", role: "Engineer" },
  { name: "Mira Okafor", role: "Designer" },
  { name: "Jonah Pierce", role: "Product manager" },
  { name: "Leila Haddad", role: "Engineer" },
  { name: "Kenji Watanabe", role: "Data analyst" },
  { name: "Priya Nair", role: "Design engineer" },
  { name: "Owen Brandt", role: "Support lead" },
  { name: "Sofia Lindqvist", role: "Engineer" },
  { name: "Malik Johnson", role: "Marketing lead" },
  { name: "Elena Petrova", role: "Finance" },
  { name: "Rafael Costa", role: "Engineer" },
  { name: "Hana Kim", role: "Researcher" }
]

/**
 * Every member of a team, where only the body scrolls.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function LongContent() {
  return (
    <Sheet>
      <SheetTrigger variant="outline">
        <UsersIcon aria-hidden="true" />
        {TEAM.length} members
      </SheetTrigger>
      <SheetContent>
        <SheetHeader>
          <SheetTitle>Team members</SheetTitle>
          <SheetDescription>Everyone in Acme Inc.</SheetDescription>
        </SheetHeader>
        <SheetBody>
          <ul className="flex flex-col">
            {TEAM.map((member) => (
              <li
                key={member.name}
                className="flex h-14 min-w-0 items-center gap-3 [&+&]:shadow-[inset_0_1px_0_var(--color-hairline)]"
              >
                <Avatar name={member.name} size="sm" />
                <span className="min-w-0 flex-1 truncate font-medium">{member.name}</span>
                <span className="shrink-0 text-sm text-fg-subtle">{member.role}</span>
              </li>
            ))}
          </ul>
        </SheetBody>
        <SheetFooter>
          <SheetClose>Done</SheetClose>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  )
}
