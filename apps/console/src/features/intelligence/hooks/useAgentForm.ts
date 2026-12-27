/**
 * The form behind the agent dialog.
 * @stability unstable
 * @since 0.0.1
 */
import type { AgentSummary } from "@envoyos/api/Agents"
import type { Definition } from "@envoyos/protocol/Agents"
import { useForm } from "@tanstack/react-form"
import { Exit, Schema } from "effect"
import { useMemo } from "react"

import { useScreen } from "../../../hooks/useScreen.ts"
import { useWrite } from "../../../hooks/useWrite.ts"
import { saveAgent } from "../atoms/agents.ts"
import { type Application, defaultPrivacy, type ModelChoice } from "../model/agentAccess.ts"
import { agentForm, type AgentFormValues } from "../model/agentForm.ts"

/**
 * Hold an agent's values and save them. A new agent starts with the app's first model and small limits. `done` runs
 * after a save.
 * @stability unstable
 * @category hooks
 * @since 0.0.1
 */
export function useAgentForm({ app, current, initial, template, choices, done }: {
  app: Application
  current: typeof AgentSummary.Type | undefined
  initial: typeof Definition.Type | undefined
  template: Application["templates"][number] | undefined
  choices: ReadonlyArray<ModelChoice>
  done: () => void
}) {
  const { notify } = useScreen()
  const save = useWrite(saveAgent(current?.id ?? "new"))

  const schema = useMemo(
    () =>
      agentForm({
        app: app.id,
        previous: current && { id: current.id, revision: current.revision },
        initial
      }),
    [app.id, current, initial]
  )
  const first = choices[0]
  const defaultValues: typeof AgentFormValues.Encoded = {
    name: initial?.name ?? template?.name ?? "",
    instructions: initial?.instructions ?? template?.instructions ?? "",
    profile: initial?.profile ?? first?.id ?? "",
    privacy: initial?.privacy ?? (first && defaultPrivacy(first)) ?? "",
    setup: initial?.setup ?? [],
    grants: initial?.grants ?? [],
    spend: String((initial?.maxCost ?? 50000) / 1000000),
    turns: String(initial?.maxTurns ?? 5),
    calls: String(initial?.maxTools || 4),
    tokens: String(initial?.maxTokens ?? Math.min(1024, first?.item.maxTokens ?? 1024)),
    seconds: String((initial?.timeout ?? 120000) / 1000)
  }

  const form = useForm({
    defaultValues,
    validators: { onChange: Schema.toStandardSchemaV1(schema) },
    onSubmit: ({ value }) =>
      save.submit(Schema.decodeSync(schema)(value)).then((exit) => {
        if (Exit.isFailure(exit)) return

        notify(current ? "Agent saved" : "Agent created")
        done()
      })
  })

  return { form, save }
}

/**
 * The agent form, for the parts of the dialog that draw its fields.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type AgentFormState = ReturnType<typeof useAgentForm>["form"]
