/**
 * One "then" line of an automation: what happens, and what it needs.
 * @stability unstable
 * @since 0.0.1
 */
import type { Rule, Step } from "@envoyos/protocol/Automation"
import { AppMark } from "@envoyos/react-host/AppLabel"
import { Badge } from "@envoyos/ui/badge"
import { Button } from "@envoyos/ui/button"
import {
  BellIcon,
  ClockIcon,
  FileTextIcon,
  ScanIcon,
  ShieldCheckIcon,
  SparklesIcon,
  Trash2Icon
} from "@envoyos/ui/icons"
import type { ReactNode } from "react"

import { actionOf, type RuleAction, type RuleApps, type Trigger } from "../model/ruleCatalog.ts"
import { stepProblem } from "../model/ruleDraft.ts"
import { RuleChoice, type RuleOptionGroup } from "./RuleChoice.tsx"
import { StepFields } from "./StepFields.tsx"

const icons: Partial<Record<typeof Step.Type["_tag"], ReactNode>> = {
  notify: <BellIcon size={16} className="text-icon" />,
  approval: <ShieldCheckIcon size={16} className="text-icon" />,
  wait: <ClockIcon size={16} className="text-icon" />,
  scan: <ScanIcon size={16} className="text-icon" />,
  ocr: <FileTextIcon size={16} className="text-icon" />,
  generate: <SparklesIcon size={16} className="text-icon" />
}

const option = (action: RuleAction) => ({
  id: action.id,
  name: action.title,
  icon: action.app ? <AppMark app={action.app.id} /> : icons[action.step._tag],
  ...action.marks.length && { note: action.marks.join(". ") }
})

/**
 * Every action as choices, the system's own first and then each app's.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export function actionGroups(actions: ReadonlyArray<RuleAction>, apps: RuleApps): ReadonlyArray<RuleOptionGroup> {
  return [
    { options: actions.filter((action) => !action.app).map(option) },
    ...apps.map((app) => ({
      label: app.name,
      options: actions.filter((action) => action.app?.id === app.id).map(option)
    }))
  ]
}

/**
 * The step at `index`. Its action can be changed in place. What it still needs shows under that field once `checked`,
 * and a step whose app is gone says so at once.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function RuleStep({ apps, rule, trigger, actions, fields, index, checked, choose, change, remove }: {
  apps: RuleApps
  rule: typeof Rule.Type
  trigger: Trigger | undefined
  actions: ReadonlyArray<RuleAction>
  fields: ReadonlyArray<string>
  index: number
  checked: boolean
  choose: (action: RuleAction) => void
  change: (step: typeof Step.Type) => void
  remove: () => void
}) {
  const step = rule.steps[index]!
  const action = actionOf(actions, step)
  const problem = stepProblem(rule, index, action, fields)
  const shown = checked || !action ? problem : undefined
  // A step's own field says what it lacks. A missing app or scan has no field, so the step says it.
  const own = !action || step._tag === "ocr" ? shown : undefined

  return (
    <li className="grid gap-3 rounded-xl border border-hairline p-4">
      <div className="flex min-w-0 items-start gap-2">
        <div className="flex min-w-0 grow flex-wrap items-center gap-2 text-[13px]">
          <span className="font-medium">{index ? "and then" : "Then"}</span>
          <RuleChoice
            label={"Step " + (index + 1)}
            value={action?.id ?? ""}
            placeholder="No longer available"
            invalid={!!own}
            groups={actionGroups(actions, apps)}
            change={(id) => {
              const next = actions.find((each) => each.id === id)
              if (next) choose(next)
            }}
          />
          {action?.app && <span className="text-fg-muted">in {action.app.name}</span>}
          {action?.marks.map((mark) => (
            <Badge key={mark} tone={mark === "Changes data" ? "neutral" : "paused"}>{mark}</Badge>
          ))}
        </div>
        {rule.steps.length > 1 && (
          <Button variant="ghost" size="icon" aria-label={"Remove step " + (index + 1)} onClick={remove}>
            <Trash2Icon />
          </Button>
        )}
      </div>
      {action && (
        <StepFields
          step={step}
          action={action}
          rule={rule}
          trigger={trigger}
          fields={fields}
          problem={shown}
          change={change}
        />
      )}
      {own && <p role="alert" className="text-xs text-danger-fg">{own}</p>}
    </li>
  )
}
