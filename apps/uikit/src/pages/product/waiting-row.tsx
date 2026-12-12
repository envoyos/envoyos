import { useMemo, useState } from "react"

import { toast } from "@envoyos/ui/toast"
import type { PersonStanding } from "../../examples/domain/people/Person.ts"
import { WaitingRow } from "../../examples/tide/people/waiting-row.tsx"
import { SuggestionRow } from "../../examples/tide/suggestions/suggestion-row.tsx"

import { ChoiceBar } from "../../docs/choice-bar.tsx"
import { Note, Preview, Section } from "../../docs/kit.tsx"
import { PERSONAL_REF, PRODUCT_REF } from "../../docs/samples/accounts.ts"
import { MENTION_REPLY } from "../../docs/samples/suggestion-states.ts"
import { KAITO, LENA, REPLY_POST } from "../../docs/samples/x.ts"
import { DemoBar } from "../../docs/states.tsx"
import type { PageMeta } from "../../registry.ts"

export const meta: PageMeta = {
  title: "Waiting row",
  group: "People",
  order: 3,
  lead:
    "Someone waiting for an answer, on Home and People's Waiting tab: who, how long, what they wrote, the reply drafted for it, then Ask, Open in X and Done.",
  uses: []
}

type State = "drafted" | "plain" | "accounts"

const OPTIONS = [["drafted", "Drafted"], ["plain", "Not drafted"], ["accounts", "Two accounts"]] as const
const INNER: PersonStanding = { circle: "inner", reply: null }
const CAREFUL: PersonStanding = { circle: "peers", reply: "careful" }
const asked = () => toast.success({ title: "Example: Ask opens on their post" })
const done = () => toast.success({ title: "Done with @lena_dev", action: { label: "Undo", onAction: () => undefined } })
const NO_ACTIONS = {}
const HOUR = 3_600_000

function States() {
  const [state, setState] = useState<State>("drafted")
  const [opened] = useState(() => Date.now())
  const reply = useMemo(
    () => (
      <SuggestionRow
        suggestion={MENTION_REPLY}
        account={PERSONAL_REF}
        target={null}
        actions={NO_ACTIONS}
        density="compact"
      />
    ),
    []
  )
  return (
    <div className="flex w-full max-w-[600px] flex-col gap-4">
      <DemoBar>
        <ChoiceBar label="Example" options={OPTIONS} value={state} onChange={setState} />
      </DemoBar>
      <div className="flex flex-col overflow-hidden rounded-[14px] bg-bg shadow-card dark:bg-bg-2 [&>*+*]:shadow-[inset_0_1px_0_var(--color-divider)]">
        <WaitingRow
          person={LENA}
          standing={INNER}
          waitingSince={new Date(opened - 5 * HOUR)}
          text={REPLY_POST.post.text}
          postUrl="#waiting-row"
          href="#waiting-row"
          onAsk={asked}
          onDone={done}
          {...(state === "drafted" ? { reply } : {})}
          {...(state === "accounts" ? { account: PERSONAL_REF } : {})}
        />
        {state === "accounts" ?
          (
            <WaitingRow
              person={KAITO}
              standing={CAREFUL}
              waitingSince={new Date(opened - 2 * 24 * HOUR)}
              text="Example: did you ever write up how the migration went?"
              postUrl="#waiting-row"
              href="#waiting-row"
              account={PRODUCT_REF}
              onAsk={asked}
              onDone={done}
            />
          ) :
          null}
      </div>
    </div>
  )
}

export default function WaitingRowPage() {
  return (
    <Section
      title="States"
      lead="With the reply tide drafted for their post, with nothing drafted, and in a list of several accounts (each row says which account they wait on)."
    >
      <Preview stage="beige" height="md">
        <States />
      </Preview>
      <Note>
        Done takes them off every list at once with Undo in the toast; tide tells the server once Undo's time is up,
        because the server can't take a Done back. They come back when they write again. What they wrote shows on two
        lines at most, on one line however they broke it. Home shows the first five, inner circle first; People's
        Waiting tab has everyone.
      </Note>
    </Section>
  )
}
