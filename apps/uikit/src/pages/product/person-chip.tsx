import { useCallback, useState } from "react"

import { SegmentedControl, SegmentedControlItem } from "@envoyos/ui/segmented-control"
import type { PersonStanding } from "../../examples/domain/people/Person.ts"
import { PersonChip } from "../../examples/tide/people/person-chip.tsx"
import type { Standing } from "../../examples/tide/people/relationship-badges.tsx"
import { ProfileHoverCard } from "../../examples/tide/post/profile-hover-card.tsx"

import { Note, Preview, Section } from "../../docs/kit.tsx"
import { PERSONAL_REF, PRODUCT_REF } from "../../docs/samples/accounts.ts"
import { KAITO, LENA, MIRA, THEO } from "../../docs/samples/x.ts"
import { DemoBar } from "../../docs/states.tsx"
import type { PageMeta } from "../../registry.ts"

export const meta: PageMeta = {
  title: "Person chip",
  group: "People",
  order: 2,
  lead:
    "A person in a row: who they are, their circle, and the reply rule when it isn't \"always\". Use it in suggestion rows, People lists and the profile card.",
  uses: ["date-fns"]
}

type Example = { readonly person: typeof MIRA; readonly standing: PersonStanding | null }

const STATES = {
  circles: {
    label: "Circles",
    people: [
      { person: MIRA, standing: { circle: "inner", reply: null } },
      { person: KAITO, standing: { circle: "peers", reply: null } },
      { person: LENA, standing: { circle: "targets", reply: null } },
      { person: THEO, standing: { circle: "Effect core team", reply: null } }
    ]
  },
  reply: {
    label: "Reply rules",
    people: [
      { person: KAITO, standing: { circle: null, reply: "never" } },
      { person: LENA, standing: { circle: "peers", reply: "careful" } }
    ]
  },
  none: { label: "Without standing", people: [{ person: THEO, standing: null }] }
} satisfies Record<string, { readonly label: string; readonly people: ReadonlyArray<Example> }>

const TIES: ReadonlyArray<Standing> = [
  { account: PERSONAL_REF, follows: true, followedBy: true },
  { account: PRODUCT_REF, follows: false, followedBy: true }
]
const WAITING_SINCE = new Date(Date.now() - 3 * 60 * 60 * 1000)
const INNER: PersonStanding = { circle: "inner", reply: null }

function States() {
  const [state, setState] = useState<keyof typeof STATES>("circles")
  const change = useCallback((value: string | null) => setState((value ?? "circles") as keyof typeof STATES), [])
  return (
    <div className="flex w-full max-w-[560px] flex-col gap-4">
      <DemoBar>
        <SegmentedControl size="sm" value={state} onValueChange={change} aria-label="State">
          {Object.entries(STATES).map(([value, { label }]) => (
            <SegmentedControlItem key={value} value={value}>{label}</SegmentedControlItem>
          ))}
        </SegmentedControl>
      </DemoBar>
      <div className="flex flex-col gap-4 rounded-[14px] bg-bg p-5 shadow-card dark:bg-bg-2">
        {STATES[state].people.map(({ person, standing }) => (
          <PersonChip key={person.handle} person={person} standing={standing} href="#person-chip" />
        ))}
      </div>
    </div>
  )
}

export default function PersonChipPage() {
  return (
    <>
      <Section title="States" lead="Each circle by its name as written; Never reply in danger, Careful in warn.">
        <Preview stage="beige" height="md">
          <States />
        </Preview>
      </Section>

      <Section
        title="In a row"
        lead="Small, with each account's tie and how long they have waited for an answer. The badges wrap on a phone."
      >
        <Preview stage="beige" height="sm">
          <div className="flex w-full max-w-[560px] flex-col gap-3">
            <DemoBar />
            <PersonChip
              person={MIRA}
              standing={INNER}
              standings={TIES}
              waitingSince={WAITING_SINCE}
              size="sm"
            />
          </div>
        </Preview>
      </Section>

      <Section title="Profile card" lead="The hover card shows the same badges under the handle.">
        <Preview stage="beige" height="sm">
          <div className="flex w-full max-w-[560px] flex-col gap-3">
            <DemoBar />
            <p className="text-[15px] text-fg">
              Rest the pointer on{" "}
              <ProfileHoverCard user={MIRA} standing={INNER} className="font-semibold hover:underline">
                Mira Okafor
              </ProfileHoverCard>.
            </p>
          </div>
        </Preview>
        <Note>
          The circle and reply rule come from what memory keeps about the person. A person with neither shows only who
          they are.
        </Note>
      </Section>
    </>
  )
}
