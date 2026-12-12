import { useMemo } from "react"

import type { XUser } from "@envoyos/tide-domain/x/XUser"
import { buttonVariants } from "@envoyos/tide-ui/button"
import { Empty } from "@envoyos/tide-ui/empty"
import { Skeleton, SkeletonProvider } from "@envoyos/tide-ui/skeleton"
import { LoadProblem } from "@envoyos/tide-ui/tide/load-problem"
import { PersonCard } from "@envoyos/tide-ui/tide/people/person-card"
import { ProfileHeader } from "@envoyos/tide-ui/tide/people/profile-header"
import type { Standing } from "@envoyos/tide-ui/tide/people/relationship-badges"
import { ExternalLinkIcon, UsersIcon } from "lucide-react"

import { Preview, Section } from "../../docs/kit.tsx"
import { PERSONAL_REF, PRODUCT_REF } from "../../docs/samples/accounts.ts"
import { KAITO, LENA, MIRA, THEO } from "../../docs/samples/x.ts"
import { DemoBar, retry, useDemoState } from "../../docs/states.tsx"
import type { PageMeta } from "../../registry.ts"

const ICON = <UsersIcon />

export const meta: PageMeta = {
  title: "People",
  group: "People",
  order: 1,
  lead: "Who someone is and how they stand towards each of your accounts.",
  uses: ["skullet", "torph", "date-fns"]
}

const MUTUAL: ReadonlyArray<Standing> = [
  { account: PERSONAL_REF, follows: true, followedBy: true },
  { account: PRODUCT_REF, follows: false, followedBy: true }
]
const FOLLOWING: ReadonlyArray<Standing> = [{ account: PERSONAL_REF, follows: true, followedBy: false }]

function CardStates() {
  const [state, control] = useDemoState()
  return (
    <div className="flex w-full max-w-[480px] flex-col gap-3">
      <DemoBar>{control}</DemoBar>
      {state === "error" ?
        <LoadProblem onRetry={retry}>Unable to load people.</LoadProblem> :
        state === "empty" ?
        (
          <Empty
            icon={ICON}
            title="No one here yet"
            description="People show up as the extension sees them on X."
          />
        ) :
        (
          <Skeleton data={state === "loading" ? null : MIRA} sample={MIRA} label="Loading people">
            {(person) => (
              <div className="flex flex-col gap-3">
                <PersonCard person={person} standings={MUTUAL} href="#people" />
                <PersonCard person={KAITO} standings={FOLLOWING} href="#people" />
                <PersonCard person={THEO} href="#people" />
              </div>
            )}
          </Skeleton>
        )}
    </div>
  )
}

function Profile({ person }: { readonly person: XUser }) {
  const actions = useMemo(() => (
    <a
      href={`https://x.com/${person.handle}`}
      target="_blank"
      rel="noreferrer"
      className={buttonVariants({ variant: "outline", size: "sm", shape: "pill" })}
    >
      <ExternalLinkIcon aria-hidden="true" />
      Open on X
    </a>
  ), [person.handle])
  return <ProfileHeader person={person} standings={MUTUAL} actions={actions} />
}

function HeaderStates() {
  const [state, control] = useDemoState(["ready", "loading", "error"])
  return (
    <div className="flex w-full max-w-[640px] flex-col gap-3">
      <DemoBar>{control}</DemoBar>
      {state === "error" ?
        <LoadProblem onRetry={retry}>Unable to load this profile.</LoadProblem> :
        (
          <Skeleton data={state === "loading" ? null : MIRA} sample={MIRA} label="Loading profile">
            {(person) => <Profile person={person} />}
          </Skeleton>
        )}
    </div>
  )
}

export default function PeoplePage() {
  return (
    <SkeletonProvider>
      <Section
        title="Person card"
        lead="Use it in lists of people. The name opens the person; the badges show each account's tie."
      >
        <Preview stage="beige" height="xl">
          <CardStates />
        </Preview>
      </Section>

      <Section title="Profile header" lead="The top of a person's page. Use it once per screen.">
        <Preview stage="beige" height="xl">
          <HeaderStates />
        </Preview>
      </Section>

      <Section
        title="No banner"
        lead="Without a banner or an image the shapes stay; the initial takes the avatar's place."
      >
        <Preview stage="beige" height="lg">
          <div className="flex w-full max-w-[640px] flex-col gap-3">
            <DemoBar />
            <ProfileHeader person={LENA} standings={FOLLOWING} />
          </div>
        </Preview>
      </Section>
    </SkeletonProvider>
  )
}
