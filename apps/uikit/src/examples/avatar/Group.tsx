/**
 * Avatar example: a group that shows four people and counts the rest, and a group of one.
 * @stability unstable
 * @since 0.0.1
 */
import { Avatar, AvatarGroup } from "@envoyos/ui/avatar"

const EDITORS = [
  "Ana Silva",
  "Tomás Reyes",
  "Mira Okafor",
  "Jonah Pierce",
  "Leila Haddad",
  "Kenji Watanabe",
  "Priya Nair"
] as const

/**
 * A group that shows four people and counts the rest, and a group of one.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Group() {
  return (
    <div className="flex flex-col items-center gap-6">
      <div className="flex flex-col items-center gap-3">
        <AvatarGroup max={4}>
          {EDITORS.map((name) => <Avatar key={name} name={name} />)}
        </AvatarGroup>
        <span className="text-sm text-fg-muted">{EDITORS.length} people are editing this week</span>
      </div>
      {/* Below max, a group shows no count. */}
      <AvatarGroup max={4}>
        <Avatar name="Owen Brandt" />
      </AvatarGroup>
    </div>
  )
}
