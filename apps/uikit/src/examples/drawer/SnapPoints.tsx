/**
 * Drawer example: a member list that opens at 45% height and grows to full height on drag or scroll.
 * @stability unstable
 * @since 0.0.1
 */
import { Avatar } from "@envoyos/ui/avatar"
import {
  Drawer,
  DrawerBody,
  DrawerContent,
  DrawerDescription,
  DrawerHandle,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger
} from "@envoyos/ui/drawer"
import { UsersIcon } from "@envoyos/ui/icons"

const TEAM = [
  { name: "Ana Silva", email: "ana@example.com", role: "Owner" },
  { name: "Tomás Reyes", email: "tomas@example.com", role: "Engineer" },
  { name: "Mira Okafor", email: "mira@example.com", role: "Designer" },
  { name: "Jonah Pierce", email: "jonah@example.com", role: "Product manager" },
  { name: "Leila Haddad", email: "leila@example.com", role: "Engineer" },
  { name: "Kenji Watanabe", email: "kenji@example.com", role: "Data analyst" },
  { name: "Priya Nair", email: "priya@example.com", role: "Design engineer" },
  { name: "Owen Brandt", email: "owen@example.com", role: "Support lead" },
  { name: "Sofia Lindqvist", email: "sofia@example.com", role: "Engineer" },
  { name: "Malik Johnson", email: "malik@example.com", role: "Marketing lead" }
]

const SNAP_POINTS = [0.45, 1]

/**
 * A member list that opens at 45% height and grows to full height on drag or scroll.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function SnapPoints() {
  return (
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
                key={member.email}
                className="flex h-16 items-center gap-3 px-4 [&+&]:shadow-[inset_0_1px_0_var(--color-hairline)]"
              >
                <Avatar name={member.name} size="sm" />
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
  )
}
