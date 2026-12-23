/**
 * Search embedding models: semantic search state, the assigned model's build, its failed documents and the switch to
 * it.
 * @stability unstable
 * @since 0.0.1
 */
import type { SearchModel } from "@envoyos/api/Workspace"
import { origins } from "@envoyos/react/Branding"
import { useMutation } from "@envoyos/react/Requests"
import { Button } from "@envoyos/ui/button"
import type { Format } from "@envoyos/ui/format"
import { useFormat } from "@envoyos/ui/format-provider"
import { LayersIcon } from "@envoyos/ui/icons"
import { NativeSelect } from "@envoyos/ui/native-select"
import { useState } from "react"

import { StatusValue } from "../../../components/Status.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { display } from "../../../lib/displayValue.ts"
import { failureMessage, failureTag } from "../../../lib/failureMessage.ts"
import type { SearchModelSource } from "../atoms/searchModels.ts"
import { Reading, ReadingPanel } from "./ReadingPanel.tsx"

type Model = typeof SearchModel.Type

const classes = [
  ["confidential", "Confidential"],
  ["internal", "Internal"],
  ["private", "Private"]
] as const

/**
 * How many of the indexed documents a model has embedded.
 * @internal
 */
export function coverage(model: Model, format: Format) {
  return format.number(model.covered) + " of " + format.number(model.documents) + " documents embedded"
}

function addFailure(tag: string | undefined, href: (page: "ai-access" | "budgets") => string) {
  switch (tag) {
    case "FreshSignInRequired":
      return (
        <>
          Adding a model sends your content to its provider, so it needs a recent sign-in.{" "}
          <a className="underline" href={origins("app").account + "?destination=console"}>Sign in again</a>
        </>
      )
    case "Conflict":
      return "Another model is still building. Switch to it or wait for it to finish first."
    case "Invalid":
      return (
        <>
          Assign an enabled embedding profile with a vector size and this privacy class to Search embeddings.{" "}
          <a className="underline" href={href("ai-access") + "&app=system"}>Open AI access</a>
        </>
      )
    case "Budget":
      return (
        <>
          A spending limit stopped the test request. <a className="underline" href={href("budgets")}>Review budgets</a>
        </>
      )
    case "Malformed":
      return "The model returned vectors of a different size than its profile. Check the vector size in Models."
    default:
      return "Couldn’t add the model. Check the provider connection and try again."
  }
}

/**
 * The form that builds a new embedding model for the chosen privacy class.
 * @internal
 */
export function AddModel({ source, building }: { source: SearchModelSource; building: boolean }) {
  const { operator, href } = useScreen()
  const [privacy, setPrivacy] = useState<(typeof classes)[number][0]>("confidential")
  const { result, submit } = useMutation({ atom: source.add, registry: operator.runtime.registry })
  const failed = result._tag === "Failure" && !result.waiting

  return (
    <section className="grid gap-3 rounded-xl border border-hairline p-4">
      <div>
        <h2 className="font-medium">Use the assigned model</h2>
        <p className="mt-1 text-xs text-fg-muted">
          Builds vectors with the profile assigned to Search embeddings. Search keeps the current model until you
          switch.
        </p>
      </div>
      <div className="grid items-end gap-3 text-xs text-fg-muted @min-[540px]:grid-cols-[12rem_minmax(0,1fr)_auto]">
        <label className="grid gap-1.5">
          Privacy class<NativeSelect
            disabled={result.waiting || building}
            value={privacy}
            onChange={(event) => {
              const next = classes.find(([value]) => value === event.target.value)
              if (next) setPrivacy(next[0])
            }}
          >
            {classes.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </NativeSelect>
        </label>
        <p role="note" className="text-fg">
          {privacy === "private"
            ? "The text of every searchable document is sent to the assigned model. Private allows only local models."
            : "The text of every searchable document is sent to the assigned model’s provider. A hosted provider receives it outside this machine."}
        </p>
        <Button
          size="sm"
          loading={result.waiting}
          disabled={result.waiting || building}
          onClick={() => submit(privacy)}
        >
          Use the assigned model
        </Button>
      </div>
      {building && <p className="text-xs text-fg-muted">A model is building. Switch to it before adding another.</p>}
      {failed && (
        <p role="alert" className="text-xs text-danger">
          {addFailure(failureTag(result), (page) => href(page))}
        </p>
      )}
    </section>
  )
}

function Failures({ model, source }: { model: Model; source: SearchModelSource }) {
  const format = useFormat()
  const { operator } = useScreen()
  const { result, submit } = useMutation({ atom: source.retry(model.key), registry: operator.runtime.registry })

  if (!model.failed) return null

  return (
    <div className="col-span-full grid gap-1.5">
      <div className="flex flex-wrap items-center gap-3">
        <h4 className="mr-auto text-xs font-medium text-danger">
          {model.failed === 1 ? "1 document failed" : format.number(model.failed) + " documents failed"}
        </h4>
        <Button
          size="sm"
          variant="secondary"
          loading={result.waiting}
          disabled={result.waiting}
          onClick={() => submit()}
        >
          Retry failed documents
        </Button>
      </div>
      <ul className="grid gap-1 text-xs">
        {model.failures.map((item) => (
          <li
            key={item.app + "/" + item.kind + "/" + item.id}
            className="grid gap-x-3 @min-[670px]:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]"
          >
            <code className="wrap-anywhere text-fg">{item.app + "/" + item.kind + "/" + item.id}</code>
            <span className="text-fg-muted">{item.reason ?? "No reason recorded."}</span>
          </li>
        ))}
      </ul>
      {result._tag === "Failure" && !result.waiting && (
        <p role="alert" className="text-xs text-danger">
          {failureMessage(result) ?? "Couldn’t retry the failed documents. Check your connection and try again."}
        </p>
      )}
    </div>
  )
}

function activateFailure(tag: string | undefined) {
  return tag === "Conflict"
    ? "Some documents are still queued. Try again when the build finishes."
    : "Couldn’t switch models. Refresh and try again."
}

function ModelRow({ model, source }: { model: Model; source: SearchModelSource }) {
  const format = useFormat()
  const { operator } = useScreen()
  const { result, submit } = useMutation({ atom: source.activate(model.key), registry: operator.runtime.registry })
  const ready = model.state === "building" && model.pending === 0

  return (
    <div className="grid grid-cols-[1fr_auto] items-center gap-x-5 gap-y-2 p-4 text-xs text-fg-muted @min-[670px]:grid-cols-[2fr_1fr_1.5fr_auto]">
      <div className="min-w-0">
        <h3 className="wrap-anywhere text-[13px] font-medium text-fg">{model.model}</h3>
        <p className="mt-1">
          <code className="wrap-anywhere select-all">{model.key}</code>
        </p>
        <p className="mt-1">
          {format.number(model.dimension)} dimensions, {model.privacy} content
        </p>
      </div>
      <StatusValue name={model.state === "building" && ready ? "Ready" : model.state} />
      <div className="grid gap-1 tabular-nums">
        <span>{coverage(model, format)}</span>
        {model.pending > 0 && <span>{format.number(model.pending)} queued</span>}
        <span>
          {model.activated === null
            ? "Added " + display("createdAt", model.created, format)
            : "Activated " + display("activatedAt", model.activated, format)}
        </span>
      </div>
      {ready && (
        <Button size="sm" loading={result.waiting} disabled={result.waiting} onClick={() => submit()}>
          Switch to new model
        </Button>
      )}
      {result._tag === "Failure" && !result.waiting && (
        <p role="alert" className="col-span-full text-danger">{activateFailure(failureTag(result))}</p>
      )}
      <Failures model={model} source={source} />
    </div>
  )
}

/**
 * Every embedding model, with its build progress and actions.
 * @internal
 */
export function ModelList({ models, source }: { models: ReadonlyArray<Model>; source: SearchModelSource }) {
  return (
    <section className="grid gap-2">
      <h2 className="font-medium">Embedding models</h2>
      <div className="divide-y divide-hairline rounded-xl border border-hairline">
        {!models.length && <p className="p-4 text-xs text-fg-muted">No models yet.</p>}
        {models.map((model) => <ModelRow key={model.key} model={model} source={source} />)}
      </div>
    </section>
  )
}

function Semantic({ models }: { models: ReadonlyArray<Model> }) {
  const format = useFormat()
  const active = models.find((model) => model.state === "active")
  const building = models.find((model) => model.state === "building")
  const shown = building ?? active

  return (
    <ReadingPanel
      heading="Semantic search"
      icon={<LayersIcon size={16} className="text-icon" />}
      {...shown && { rate: shown.documents ? shown.covered / shown.documents : null }}
    >
      <Reading label="State" value={<StatusValue name={active ? "Active" : building ? "Building" : "Off"} />} />
      {active && <Reading label="Active model" value={active.model} />}
      {active && <Reading label="Vector size" value={format.number(active.dimension)} />}
      {building && <Reading label="Building" value={building.model} />}
      {shown && <Reading label="Coverage" value={coverage(shown, format)} />}
      {!shown && (
        <p className="py-2.5 text-xs text-fg-muted">
          Search matches words only. Assign an embedding profile to Search embeddings in AI access, then use it here.
        </p>
      )}
    </ReadingPanel>
  )
}

/**
 * The semantic search state, the form that adds a model and every model.
 * @internal
 */
export function SearchModelsLayout({ models, source }: { models: ReadonlyArray<Model>; source: SearchModelSource }) {
  return (
    <>
      <Semantic models={models} />
      <AddModel source={source} building={models.some((model) => model.state === "building")} />
      <ModelList models={models} source={source} />
    </>
  )
}
