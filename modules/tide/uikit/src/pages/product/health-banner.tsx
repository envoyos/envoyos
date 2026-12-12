import { useCallback, useState } from "react"

import { Button } from "@envoyos/tide-ui/button"
import { HealthBanner } from "@envoyos/tide-ui/tide/home/health-banner"
import { toast } from "@envoyos/tide-ui/toast"

import { ChoiceBar } from "../../docs/choice-bar.tsx"
import { Note, Preview, Section } from "../../docs/kit.tsx"
import { PERSONAL_REF, PRODUCT_REF } from "../../docs/samples/accounts.ts"
import { DemoBar } from "../../docs/states.tsx"
import type { PageMeta } from "../../registry.ts"

export const meta: PageMeta = {
  title: "Health banner",
  group: "Home",
  order: 4,
  lead:
    "A quiet line on Home when an account looks unwell today: the leading flag in words, Why? for the explanation, and hidden for the day on close.",
  uses: []
}

type State = "one" | "more" | "two"

const OPTIONS = [["one", "One flag"], ["more", "Several flags"], ["two", "Two accounts"]] as const
const why = () => toast.success({ title: "Example: opens a sheet with every flag and the explanation" })

function States() {
  const [state, setState] = useState<State>("one")
  const [hidden, setHidden] = useState<ReadonlyArray<string>>([])
  const hide = useCallback((id: string) => () => setHidden((now) => [...now, id]), [])
  const reset = useCallback(() => setHidden([]), [])
  const personal = !hidden.includes("personal")
  const product = state === "two" && !hidden.includes("product")
  return (
    <div className="flex w-full max-w-[640px] flex-col gap-4">
      <DemoBar>
        <ChoiceBar label="Example" options={OPTIONS} value={state} onChange={setState} />
      </DemoBar>
      <div className="flex flex-col gap-2">
        {personal ?
          (
            <HealthBanner
              account={PERSONAL_REF}
              line="Reach on @envoy_builds is 54% of its usual, under 60%."
              others={state === "more" ? 2 : 0}
              onWhy={why}
              onDismiss={hide("personal")}
            />
          ) :
          null}
        {product ?
          (
            <HealthBanner
              account={PRODUCT_REF}
              line="@namera_app lost 14 followers this week, more than three times the usual."
              onWhy={why}
              onDismiss={hide("product")}
            />
          ) :
          null}
        {personal || product ? null : <Button variant="secondary" size="sm" onClick={reset}>Show them again</Button>}
      </div>
    </div>
  )
}

export default function HealthBannerPage() {
  return (
    <Section
      title="States"
      lead="One flag, several on one account (the most telling leads), and two accounts each with its own line. Close hides one."
    >
      <Preview stage="beige" height="sm">
        <States />
      </Preview>
      <Note>
        It informs and never stops anything. A reach drop leads, then an unfollow spike, no posts, a posting burst and
        few replies; a stale capture never makes a banner, since Home already nudges to capture. Closing hides it until
        tomorrow in this browser. Why? opens a sheet with every flag and tide's explanation, or says there's none yet.
      </Note>
    </Section>
  )
}
