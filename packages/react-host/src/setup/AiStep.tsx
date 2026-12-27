/**
 * AI for every app from one key: pick a provider, paste its key, see the models it set up.
 * @stability unstable
 * @since 0.0.1
 */
import type { Provider } from "@envoyos/protocol/ai/Profiles"
import { defaultMonthlyLimit, type QuickStartResult } from "@envoyos/protocol/ai/QuickStart"
import type { SetupState } from "@envoyos/protocol/Setup"
import { Button } from "@envoyos/ui/button"
import { Disclosure } from "@envoyos/ui/collapsible"
import { Field, FieldError, FieldLabel } from "@envoyos/ui/field"
import { useFormat } from "@envoyos/ui/format-provider"
import { ArrowUpRight, SparklesIcon, WalletIcon } from "@envoyos/ui/icons"
import { NumberInput } from "@envoyos/ui/number-input"
import { ProviderMark } from "@envoyos/ui/provider-mark"
import { RadioCard, RadioGroup } from "@envoyos/ui/radio-group"
import { SettingsRow } from "@envoyos/ui/settings-list"
import { Exit, Redacted } from "effect"
import { useState } from "react"

import { quickStart } from "./SetupAtoms.ts"
import { aiChoices, stepOf } from "./SetupModel.ts"
import { useSetupWrite } from "./SetupRequests.ts"
import { SecretField, StepBody, StepForm, StepResult, ValueField } from "./StepParts.tsx"

type Result = typeof QuickStartResult.Type

const microdollars = 1_000_000

function KeyForm({ onReady }: { readonly onReady: (result: Result) => void }) {
  const start = useSetupWrite(quickStart)
  const [provider, setProvider] = useState<typeof Provider.Type>("anthropic")
  const [key, setKey] = useState("")
  const [address, setAddress] = useState("")
  const [account, setAccount] = useState("")
  const [model, setModel] = useState("")
  const [limit, setLimit] = useState<number | null>(defaultMonthlyLimit / microdollars)
  // The answer asks for the account or the model of the services that do not tell, and the field then stays.
  const [asks, setAsks] = useState<"account" | "models">()
  const { refusal } = start
  const asked = refusal?.field === "account" || refusal?.field === "models" ? refusal.field : undefined
  if (asked && asked !== asks) setAsks(asked)

  const choice = aiChoices.find((item) => item.provider === provider) ?? aiChoices[0]!
  const ready = choice.address ? !!address.trim() : !!key.trim()
  const errorOf = (field: string) => refusal?.field === field ? refusal.text : undefined
  const elsewhere = ["account", "baseUrl", "models"].includes(refusal?.field ?? "")

  const choose = (value: typeof Provider.Type) => {
    setProvider(value)
    setKey("")
    setAsks(undefined)
  }

  const submit = () =>
    start.submit({
      provider,
      ...key.trim() && { key: Redacted.make(key.trim()) },
      ...choice.address && { baseUrl: address.trim() },
      ...asks === "account" && account.trim() && { account: account.trim() },
      ...asks === "models" && model.trim() && { models: { smart: model.trim(), fast: model.trim() } },
      ...limit !== null && { monthlyLimit: Math.round(limit * microdollars) }
    }).then((exit) => {
      if (Exit.isSuccess(exit)) onReady(exit.value)
    })

  return (
    <StepForm action="Set up AI" pending={start.pending} ready={ready} submit={submit}>
      <RadioGroup
        aria-label="AI provider"
        value={provider}
        onValueChange={(value) => choose(value as typeof Provider.Type)}
        className="grid grid-cols-2 gap-2 sm:grid-cols-3"
      >
        {aiChoices.map((item) => (
          <RadioCard
            key={item.provider}
            value={item.provider}
            icon={<ProviderMark provider={item.provider} />}
            title={item.name}
            className={"gap-2 px-2.5 py-2.5 text-[13px]" + (item.provider === "compatible" ? " col-span-full" : "")}
          />
        ))}
      </RadioGroup>
      {choice.address && (
        <ValueField
          label="Address"
          placeholder={choice.address}
          value={address}
          onChange={setAddress}
          error={errorOf("baseUrl") ?? (provider === "ollama" && !elsewhere ? refusal?.text : undefined)}
        />
      )}
      {provider !== "ollama" && (
        <SecretField
          label={choice.keys ? choice.name + " key" : "Key, if it needs one"}
          value={key}
          onChange={setKey}
          error={elsewhere ? undefined : refusal?.text}
          action={choice.keys && (
            <Button
              variant="link"
              render={<a href={choice.keys} target="_blank" rel="noreferrer" />}
            >
              Get a key<ArrowUpRight aria-hidden="true" />
            </Button>
          )}
        />
      )}
      {asks === "account" && (
        <ValueField label="Account ID" value={account} onChange={setAccount} error={errorOf("account")} />
      )}
      {asks === "models" && <ValueField label="Model" value={model} onChange={setModel} error={errorOf("models")} />}
      <Limit value={limit} onChange={setLimit} />
    </StepForm>
  )
}

function Limit({ value, onChange }: {
  readonly value: number | null
  readonly onChange: (value: number | null) => void
}) {
  const format = useFormat()

  return (
    <Disclosure
      label="Monthly limit"
      trailing={format.money(value === null ? defaultMonthlyLimit : value * microdollars)}
    >
      <Field className="max-w-52" invalid={value === null}>
        <FieldLabel>Most to spend each month</FieldLabel>
        <NumberInput min={1} max={100_000} step={5} unit="USD" value={value} onValueChange={onChange} />
        {value === null && <FieldError>Enter an amount.</FieldError>}
      </Field>
    </Disclosure>
  )
}

const tiers = { smart: "For demanding work", fast: "For quick answers" }

/**
 * The AI step.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function AiStep({ state }: { readonly state: typeof SetupState.Type }) {
  const format = useFormat()
  const [result, setResult] = useState<Result>()
  const [changing, setChanging] = useState(false)
  const { status, summary } = stepOf(state, "ai")

  if (changing || !result && status !== "done") {
    return (
      <KeyForm
        onReady={(value) => {
          setResult(value)
          setChanging(false)
        }}
      />
    )
  }

  return (
    <StepBody>
      <StepResult title="AI is ready" onChange={() => setChanging(true)}>
        {result
          ? result.models.map((item) => (
            <SettingsRow
              key={item.tier}
              icon={<ProviderMark provider={result.provider} />}
              title={item.model}
              hint={tiers[item.tier as keyof typeof tiers]}
            />
          ))
          : <SettingsRow icon={<SparklesIcon />} title="Models" hint={summary} />}
        {result && (
          <SettingsRow icon={<WalletIcon />} title="Monthly limit">{format.money(result.monthlyLimit)}</SettingsRow>
        )}
      </StepResult>
      {!!result?.unserved.length && (
        <p className="mt-3 px-1 text-xs leading-4 text-fg-muted">
          {result.unserved.map((item) => item.name).join(", ")} still needs a model of its own. Choose it in Console.
        </p>
      )}
    </StepBody>
  )
}
