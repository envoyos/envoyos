/**
 * Smart search: whether it is on, the model being prepared, the documents it could not read and every model.
 * @stability unstable
 * @since 0.0.1
 */
import type { SearchModel } from "@envoyos/api/Workspace"
import { AppLabel } from "@envoyos/react-host/AppLabel"
import { useMutation } from "@envoyos/react/Requests"
import { Button } from "@envoyos/ui/button"
import type { Format } from "@envoyos/ui/format"
import { useFormat } from "@envoyos/ui/format-provider"
import { CircleAlertIcon, ModelIcon, SparklesIcon } from "@envoyos/ui/icons"
import { InfoTip } from "@envoyos/ui/info-tip"
import { Progress } from "@envoyos/ui/progress"
import { SettingsList, SettingsRow } from "@envoyos/ui/settings-list"
import { useState } from "react"

import { useScreen } from "../../../hooks/useScreen.ts"
import { failureMessage, failureTag } from "../../../lib/failureMessage.ts"
import type { SearchModelSource } from "../atoms/searchModels.ts"
import { SearchModelDialog } from "./SearchModelDialog.tsx"
import { SearchModelTable } from "./SearchModelTable.tsx"

type Model = typeof SearchModel.Type

const coverage = (model: Model, format: Format) =>
  format.number(model.covered) + " of " + format.number(model.documents) + " documents ready"

function Building({ model, source }: { model: Model; source: SearchModelSource }) {
  const format = useFormat()
  const { operator } = useScreen()
  const { result, submit } = useMutation({ atom: source.activate(model.key), registry: operator.runtime.registry })
  const ready = model.pending === 0
  const failed = result._tag === "Failure" && !result.waiting

  return (
    <SettingsRow
      icon={<ModelIcon />}
      title={ready ? model.model + " is ready" : "Preparing " + model.model}
      hint={
        <span className="grid gap-0.5">
          <span className="tabular-nums">{coverage(model, format)}</span>
          {failed && (
            <span role="alert" className="text-danger-fg">
              {failureTag(result) === "Conflict"
                ? "Some documents are still waiting. Try again when they are done."
                : "Couldn’t switch models. Refresh and try again."}
            </span>
          )}
        </span>
      }
    >
      {ready ?
        <Button loading={result.waiting} disabled={result.waiting} onClick={() => submit()}>Switch to it</Button> :
        (
          <Progress
            className="w-40"
            aria-label={"Preparing " + model.model}
            value={model.documents ? 100 * (model.documents - model.pending) / model.documents : 0}
          />
        )}
    </SettingsRow>
  )
}

function Failures({ model, source }: { model: Model; source: SearchModelSource }) {
  const format = useFormat()
  const { operator } = useScreen()
  const { result, submit } = useMutation({ atom: source.retry(model.key), registry: operator.runtime.registry })

  return (
    <SettingsRow
      icon={<CircleAlertIcon className="text-danger" />}
      title={model.failed === 1 ? "1 document couldn’t be read" : format.number(model.failed) +
        " documents couldn’t be read"}
      hint={
        <span className="grid gap-1 pt-0.5">
          {model.failures.map((item) => (
            <span key={item.app + "/" + item.kind + "/" + item.id} className="flex flex-wrap items-center gap-x-2">
              <span className="text-fg">
                <AppLabel app={item.app} />
              </span>
              <span className="wrap-anywhere text-fg">{item.id}</span>
              <span>{item.reason ?? "No reason recorded."}</span>
            </span>
          ))}
          {result._tag === "Failure" && !result.waiting && (
            <span role="alert" className="text-danger-fg">
              {failureMessage(result) ?? "Couldn’t try again. Check your connection."}
            </span>
          )}
        </span>
      }
    >
      <Button variant="secondary" loading={result.waiting} disabled={result.waiting} onClick={() => submit()}>
        Try again
      </Button>
    </SettingsRow>
  )
}

/**
 * The smart search card, then every model behind a disclosure.
 * @internal
 */
export function SearchModelsLayout({ models, source }: { models: ReadonlyArray<Model>; source: SearchModelSource }) {
  const format = useFormat()
  const [choosing, choose] = useState(false)

  const active = models.find((model) => model.state === "active")
  const building = models.find((model) => model.state === "building")
  const troubled = models.filter((model) => model.failed > 0)

  return (
    <div className="grid gap-3">
      <SettingsList aria-label="Smart search">
        <SettingsRow
          icon={<SparklesIcon />}
          title={
            <>
              {active ? "Smart search is on" : "Smart search is off"}
              <InfoTip label="About smart search">
                <p>Finds things by meaning, not only by the same words. An AI model reads your documents to do it.</p>
              </InfoTip>
            </>
          }
          hint={active
            ? "Uses " + active.model + (active.covered < active.documents ? ", " + coverage(active, format) : "")
            : "Search only matches words."}
        >
          <Button variant="secondary" disabled={!!building} onClick={() => choose(true)}>
            {active ? "Change model…" : "Turn on…"}
          </Button>
        </SettingsRow>
        {building && <Building model={building} source={source} />}
        {troubled.map((model) => <Failures key={model.key} model={model} source={source} />)}
      </SettingsList>
      <SearchModelTable models={models} />
      {choosing && <SearchModelDialog source={source} first={!active} close={() => choose(false)} />}
    </div>
  )
}
