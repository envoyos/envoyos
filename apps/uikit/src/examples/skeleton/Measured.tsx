/**
 * Skeleton example: a skeleton measured from the real card rendered with sample data.
 * @stability unstable
 * @since 0.0.1
 */
import { useEffect, useRef, useState } from "react"

import { Avatar } from "@envoyos/ui/avatar"
import { Button } from "@envoyos/ui/button"
import { RefreshCwIcon } from "@envoyos/ui/icons"
import { Skeleton, SkeletonProvider } from "@envoyos/ui/skeleton"

interface Person {
  readonly name: string
  readonly email: string
  readonly projects: number
}

const SAMPLE: Person = { name: "Sample Person", email: "sample@example.com", projects: 3 }

const MIRA: Person = { name: "Mira Okafor", email: "mira@example.com", projects: 14 }

function PersonCard({ person }: { readonly person: Person }) {
  return (
    <div className="panel-surface flex w-full max-w-[340px] items-center gap-2 rounded-xl bg-panel p-3 shadow-card">
      <Avatar name={person.name} />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="truncate font-semibold">{person.name}</span>
        <span className="truncate text-sm text-fg-muted">{person.email}</span>
      </div>
      <span className="text-sm text-fg-muted">{person.projects} projects</span>
    </div>
  )
}

/**
 * A skeleton measured from the real card rendered with sample data.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Measured() {
  const [person, setPerson] = useState<Person | null>(null)
  const timer = useRef(0)

  // The first load starts on mount, so the card opens on its skeleton.
  useEffect(() => {
    timer.current = window.setTimeout(() => setPerson(MIRA), 1400)
    return () => window.clearTimeout(timer.current)
  }, [])

  const reload = () => {
    setPerson(null)
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setPerson(MIRA), 1400)
  }

  return (
    <SkeletonProvider>
      <div className="flex w-full min-w-0 max-w-[340px] flex-col items-stretch gap-5 [&>button]:self-center [&>[skullet-reveal]]:min-w-0">
        <Skeleton data={person} sample={SAMPLE} label="Loading person">
          {(loaded) => <PersonCard person={loaded} />}
        </Skeleton>
        <Button variant="secondary" onClick={reload} disabled={person === null}>
          <RefreshCwIcon aria-hidden="true" />
          Reload
        </Button>
      </div>
    </SkeletonProvider>
  )
}
