/**
 * Radio group example: pick a project owner from cards, with an away teammate disabled.
 * @stability unstable
 * @since 0.0.1
 */
import { Avatar } from "@envoyos/ui/avatar"
import { RadioCard, RadioGroup } from "@envoyos/ui/radio-group"

const OWNERS = [
  { username: "ana", name: "Ana Silva", role: "Owner", away: false },
  { username: "tomas", name: "Tomás Reyes", role: "Engineer", away: false },
  { username: "mira", name: "Mira Okafor", role: "Designer", away: false },
  { username: "leila", name: "Leila Haddad", role: "Engineer", away: true }
] as const

/**
 * Pick a project owner from cards, with an away teammate disabled.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Cards() {
  return (
    <RadioGroup defaultValue="ana" aria-label="Owner" className="w-full max-w-96 gap-2">
      {OWNERS.map((owner) => (
        <RadioCard
          key={owner.username}
          value={owner.username}
          title={owner.name}
          description={owner.away ? "Away until Monday" : owner.role}
          icon={
            <span aria-hidden="true" className="inline-flex">
              <Avatar name={owner.name} size="sm" />
            </span>
          }
          disabled={owner.away}
        />
      ))}
    </RadioGroup>
  )
}
