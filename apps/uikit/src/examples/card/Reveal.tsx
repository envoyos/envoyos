/**
 * Card example: a name card that flips up with a shine, replayed on demand.
 * @stability unstable
 * @since 0.0.1
 */
import { useState } from "react"

import { Badge } from "@envoyos/ui/badge"
import { Button } from "@envoyos/ui/button"
import { NameCard } from "@envoyos/ui/card"

/**
 * A name card that flips up with a shine, replayed on demand.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Reveal() {
  const [run, setRun] = useState(0)

  return (
    <div className="flex w-full max-w-[320px] flex-col items-center gap-5">
      {/* A new key mounts a fresh card, because reveal plays once. */}
      <NameCard
        key={run}
        name="Northwind"
        status={
          <Badge tone="live" size="sm" dot="pulse">
            Active
          </Badge>
        }
        count={1947}
        countLabel="members"
        reveal
        className="w-full"
      />
      <Button variant="secondary" onClick={() => setRun((value) => value + 1)}>
        Replay
      </Button>
    </div>
  )
}
