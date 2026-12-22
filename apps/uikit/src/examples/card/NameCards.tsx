/**
 * Card example: name cards with a status chip, a count, and a long name.
 * @stability unstable
 * @since 0.0.1
 */
import { Badge } from "@envoyos/ui/badge"
import { NameCard } from "@envoyos/ui/card"

/**
 * Name cards with a status chip, a count, and a long name.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function NameCards() {
  return (
    <>
      <NameCard
        name="Acme Inc."
        status={
          <Badge tone="live" size="sm" dot="pulse">
            Active
          </Badge>
        }
        count={4812}
        countLabel="members"
        className="w-full max-w-[300px]"
      />
      <NameCard
        name="Globex"
        status={
          <Badge tone="paused" size="sm" dot>
            Paused
          </Badge>
        }
        count={312}
        countLabel="members"
        className="w-full max-w-[300px]"
      />
      <NameCard
        name="A workspace with a very long name"
        count={0}
        countLabel="members"
        className="w-full max-w-[300px]"
      />
    </>
  )
}
