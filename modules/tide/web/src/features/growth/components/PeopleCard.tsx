import { ListedPerson } from "@envoyos/tide-domain/people/Person"
import { Skeleton } from "@envoyos/tide-ui/skeleton"
import { Tabs, TabsList, TabsPanel, TabsPanels, TabsTab } from "@envoyos/tide-ui/tabs"
import { LoadProblem } from "@envoyos/tide-ui/tide/load-problem"
import { PersonRow } from "@envoyos/tide-ui/tide/results/person-row"
import { formatDistanceToNowStrict } from "date-fns"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import { UserPlusIcon, UsersIcon } from "lucide-react"
import { type ReactNode, useCallback } from "react"
import { CardEmpty } from "../../../components/CardEmpty.tsx"
import { DataCard } from "../../../components/DataCard.tsx"
import { samplePerson } from "../../../lib/samplePeople.ts"

type People = ReadonlyArray<ListedPerson>
type Result = AsyncResult.AsyncResult<{ readonly items: People }, unknown>

const CLOSE_ART = <UsersIcon />
const NEW_ART = <UserPlusIcon />
const CLOSE_EMPTY = (
  <CardEmpty
    icon={CLOSE_ART}
    title="No regulars yet"
    description="People who reply to you, and you to them, show up here."
  />
)
const NEW_EMPTY = <CardEmpty icon={NEW_ART} title="No new followers this week" />

const interactions = (person: ListedPerson) => {
  const count = person.fromThem + person.fromAccount
  return count === 1 ? "1 interaction" : `${count} interactions`
}
const followedWhen = (person: ListedPerson) =>
  person.lastInteractionAt === null ?
    (person.follows ? "You follow back" : "New") :
    `${formatDistanceToNowStrict(person.lastInteractionAt.epochMilliseconds)} ago`

function List({
  result,
  empty,
  trailing,
  onRetry,
  label
}: {
  readonly result: Result
  readonly empty: ReactNode
  readonly trailing: (person: ListedPerson) => string
  readonly onRetry: () => void
  readonly label: string
}) {
  const render = useCallback(
    (people: People) =>
      people.length === 0 ? empty : (
        <ul className="-mx-2 flex flex-col">
          {people.map((person) => (
            <li key={person.profile.id}>
              <PersonRow
                person={person.profile}
                trailing={trailing(person)}
                href={`/people/${person.profile.handle}`}
              />
            </li>
          ))}
        </ul>
      ),
    [empty, trailing]
  )
  if (AsyncResult.isFailure(result)) return <LoadProblem onRetry={onRetry}>{`Couldn't load ${label}.`}</LoadProblem>
  return (
    <Skeleton
      data={AsyncResult.isSuccess(result) ? result.value.items : undefined}
      label={`Loading ${label}`}
      sample={SAMPLE}
    >
      {render}
    </Skeleton>
  )
}

// The shape the skeleton is measured from.
const SAMPLE: People = [0, 1, 2].map((index) =>
  new ListedPerson({
    profile: samplePerson(index),
    follows: true,
    followedBy: true,
    fromThem: 4,
    fromAccount: 3,
    read: 9,
    lastInteractionAt: null,
    standing: { circle: null, reply: null }
  })
)

/** The people around the account: the closest (most interactions both ways, recently) and its newest followers. */
export function PeopleCard({
  closest,
  newFollowers,
  onRetryClosest,
  onRetryNew
}: {
  readonly closest: Result
  readonly newFollowers: Result
  readonly onRetryClosest: () => void
  readonly onRetryNew: () => void
}) {
  return (
    <DataCard title="People">
      <Tabs defaultValue="closest" className="gap-3">
        <TabsList variant="pill" aria-label="Which people">
          <TabsTab value="closest" className="h-8 px-3 text-[13px]">Most engaged</TabsTab>
          <TabsTab value="new" className="h-8 px-3 text-[13px]">New followers</TabsTab>
        </TabsList>
        <TabsPanels>
          <TabsPanel value="closest">
            <List
              result={closest}
              label="the people closest to you"
              trailing={interactions}
              onRetry={onRetryClosest}
              empty={CLOSE_EMPTY}
            />
          </TabsPanel>
          <TabsPanel value="new">
            <List
              result={newFollowers}
              label="your new followers"
              trailing={followedWhen}
              onRetry={onRetryNew}
              empty={NEW_EMPTY}
            />
          </TabsPanel>
        </TabsPanels>
      </Tabs>
    </DataCard>
  )
}
