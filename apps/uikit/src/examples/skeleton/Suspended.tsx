/**
 * Skeleton example: a skeleton shown while a suspended component waits for its data.
 * @stability unstable
 * @since 0.0.1
 */
import { use, useState } from "react"

import { Avatar } from "@envoyos/ui/avatar"
import { Button } from "@envoyos/ui/button"
import { RefreshCwIcon } from "@envoyos/ui/icons"
import { SkeletonProvider, SkeletonSuspense } from "@envoyos/ui/skeleton"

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

function PendingPerson({ request }: { readonly request: Promise<Person> }) {
  return <PersonCard person={use(request)} />
}

/**
 * A skeleton shown while a suspended component waits for its data.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Suspended() {
  const [request, setRequest] = useState<Promise<Person>>()

  const reload = () => setRequest(new Promise<Person>((resolve) => window.setTimeout(() => resolve(MIRA), 1400)))

  return (
    <SkeletonProvider>
      <div className="flex w-full min-w-0 max-w-[340px] flex-col gap-5 [&>button]:self-center">
        <SkeletonSuspense skeleton={<PersonCard person={SAMPLE} />} label="Loading profile">
          {request ? <PendingPerson request={request} /> : <PersonCard person={MIRA} />}
        </SkeletonSuspense>
        <Button variant="secondary" onClick={reload}>
          <RefreshCwIcon aria-hidden="true" />
          Reload profile
        </Button>
      </div>
    </SkeletonProvider>
  )
}
