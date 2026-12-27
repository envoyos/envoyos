/**
 * The automation editor. A rule reads as a sentence: when something happens in an app, then do something.
 * @stability unstable
 * @since 0.0.1
 */
import type { AutomationPreview, Change, Inventory, Rule } from "@envoyos/protocol/Automation"
import { Button } from "@envoyos/ui/button"
import { Field, FieldLabel } from "@envoyos/ui/field"
import { useFormat } from "@envoyos/ui/format-provider"
import { PlusIcon } from "@envoyos/ui/icons"
import { Input } from "@envoyos/ui/input"
import { useEffect, useRef, useState } from "react"

import { Confirm } from "../../../components/Confirm.tsx"
import {
  actionOf,
  readableFields,
  ruleActions,
  type RuleApps,
  suggestedName,
  type Trigger,
  triggerOf
} from "../model/ruleCatalog.ts"
import { changeTrigger, isComplete, setAction, stepProblem, withLimits } from "../model/ruleDraft.ts"
import { previewSummary } from "../model/ruleReview.ts"
import { removeStep } from "../model/ruleSteps.ts"
import { RuleChoice } from "./RuleChoice.tsx"
import { RuleOptions } from "./RuleOptions.tsx"
import { actionGroups, RuleStep } from "./RuleStep.tsx"
import { RuleTrigger } from "./RuleTrigger.tsx"

const maxSteps = 16

/**
 * A rule the server checked, and what it said the rule would do.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Checked {
  readonly rule: typeof Rule.Type
  readonly preview: typeof AutomationPreview.Type
}

/**
 * Write or change one rule. Save sends it as it is, since the server reviews every rule it saves. Check asks for that
 * review alone and says what the rule would do. An answer still missing shows inside its own step after the first try.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function RuleEditor({ apps, draft, saved, cancel, checked, act, error, busy }: {
  apps: RuleApps
  /** The rule to start from: a new one, an example or the saved one. */
  draft: typeof Rule.Type
  /** The saved rule this replaces, or `undefined` for a new one. */
  saved: Pick<typeof Inventory.Type["definitions"][number], "id" | "revision"> | undefined
  cancel: () => void
  checked: Checked | undefined
  act: (input: Extract<typeof Change.Type, { _tag: "save" | "preview" }>) => void
  error: string
  busy: boolean
}) {
  const format = useFormat()
  const [rule, setRule] = useState(draft)
  const [tries, setTries] = useState(0)
  const editor = useRef<HTMLDivElement>(null)
  // Another event can leave steps with nothing to run on, so that change asks first.
  const [losing, setLosing] = useState<ReturnType<typeof changeTrigger>>()
  const trigger = triggerOf(apps, rule)
  const actions = ruleActions(apps, trigger)
  const fields = readableFields(apps, trigger, rule.steps)
  const named = { ...rule, name: rule.name.trim() || suggestedName(apps, rule) }
  const ready = trigger !== undefined && isComplete(named) &&
    rule.steps.every((step, index) => !stepProblem(rule, index, actionOf(actions, step), fields[index]!))
  const review = checked?.rule.steps === rule.steps && checked.preview

  // A long rule can hide the step that lacks an answer, so each refused try brings the first one into view.
  useEffect(() => {
    if (tries) {
      editor.current?.querySelector("[role=alert]")?.closest("li, section, div.grid")?.scrollIntoView({
        block: "nearest"
      })
    }
  }, [tries])

  const retrigger = (next: Trigger) => {
    const changed = changeTrigger(apps, rule, next)
    if (changed.removed) setLosing(changed)
    else setRule(changed.rule)
  }

  const send = (tag: "save" | "preview") => {
    if (!ready) {
      setTries(tries + 1)
      return
    }

    act(
      tag === "preview"
        ? { _tag: "preview", definition: named }
        : { _tag: "save", definition: named, revision: saved?.revision ?? 0, ...saved && { id: saved.id } }
    )
  }

  return (
    <div ref={editor} className="grid min-w-0 gap-3">
      <RuleTrigger apps={apps} rule={rule} trigger={trigger} change={retrigger} />
      <ol className="grid min-w-0 gap-3">
        {rule.steps.map((step, index) => (
          <RuleStep
            key={step.id}
            apps={apps}
            rule={rule}
            trigger={trigger}
            actions={actions}
            fields={fields[index]!}
            index={index}
            checked={tries > 0}
            choose={(action) => trigger && setRule(setAction(apps, rule, trigger, action, index))}
            change={(next) => setRule({ ...rule, steps: rule.steps.map((each, at) => at === index ? next : each) })}
            remove={() => setRule(withLimits(removeStep(rule, index)))}
          />
        ))}
      </ol>
      {trigger && rule.steps.length < maxSteps && (
        <div className="flex">
          <RuleChoice
            label="Add a step"
            value=""
            placeholder={
              <>
                <PlusIcon size={14} />Add a step
              </>
            }
            groups={actionGroups(actions, apps)}
            change={(id) => {
              const next = actions.find((action) => action.id === id)
              if (next) setRule(setAction(apps, rule, trigger, next, rule.steps.length))
            }}
          />
        </div>
      )}
      <Field>
        <FieldLabel>Name</FieldLabel>
        <Input
          aria-label="Name"
          className="h-8"
          value={rule.name}
          placeholder={suggestedName(apps, rule)}
          maxLength={128}
          onChange={(event) => setRule({ ...rule, name: event.currentTarget.value })}
        />
      </Field>
      <RuleOptions rule={rule} trigger={trigger} fields={fields[0]!} checked={tries > 0} change={setRule} />
      {review && (
        <div role="status" className="grid gap-1 rounded-xl border border-hairline bg-panel/40 p-4 text-xs">
          {previewSummary(
            review,
            rule,
            (step) => {
              const action = actionOf(actions, step)
              return action?.app?.operations.find((each) =>
                each.name === step.operation && each.version === step.version
              )
            },
            (app) => apps.find((each) => each.id === app)?.name ?? app,
            format
          ).map((line) => <p key={line}>{line}</p>)}
        </div>
      )}
      {error && <p role="alert" className="text-xs text-danger-fg">{error}</p>}
      {losing && (
        <Confirm
          title="Change the event?"
          action="Change event"
          danger
          pending={false}
          onCancel={() => setLosing(undefined)}
          onConfirm={() => {
            setRule(losing.rule)
            setLosing(undefined)
          }}
        >
          <p>
            {losing.removed === 1 ? "One step works" : losing.removed + " steps work"}{" "}
            only with the current app and will be removed.
          </p>
        </Confirm>
      )}
      <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
        <Button variant="ghost" className="mr-auto" disabled={busy} onClick={() => send("preview")}>
          Check without running
        </Button>
        <Button variant="secondary" disabled={busy} onClick={cancel}>Cancel</Button>
        <Button loading={busy} onClick={() => send("save")}>Save automation</Button>
      </div>
    </div>
  )
}
