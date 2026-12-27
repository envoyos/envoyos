/**
 * An AI provider from one key: pick it and paste the key. The models are chosen later, in Console.
 * @stability unstable
 * @since 0.0.1
 */
import { type AiResult, defaultMonthlyLimit, type SetupState } from "@envoyos/protocol/Setup"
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

import { connectAi } from "./SetupAtoms.ts"
import { aiChoices, stepOf } from "./SetupModel.ts"
import { useSetupWrite } from "./SetupRequests.ts"
import { SecretField, StepBody, StepForm, StepResult } from "./StepParts.tsx"

type Result = typeof AiResult.Type

const microdollars = 1_000_000

const nameOf = (provider: Result["provider"]) => aiChoices.find((item) => item.provider === provider)?.name ?? provider

function KeyForm({ onReady }: { readonly onReady: (result: Result) => void }) {
  const connect = useSetupWrite(connectAi)
  const [choice, setChoice] = useState(aiChoices[0]!)
  const [key, setKey] = useState("")
  const [limit, setLimit] = useState<number | null>(defaultMonthlyLimit / microdollars)

  const submit = () =>
    connect.submit({
      provider: choice.provider,
      key: Redacted.make(key.trim()),
      ...limit !== null && { monthlyLimit: Math.round(limit * microdollars) }
    }).then((exit) => {
      if (Exit.isSuccess(exit)) onReady(exit.value)
    })

  return (
    <StepForm action="Add provider" pending={connect.pending} ready={!!key.trim()} submit={submit}>
      <RadioGroup
        aria-label="AI provider"
        value={choice.provider}
        onValueChange={(value) => {
          setChoice(aiChoices.find((item) => item.provider === value) ?? choice)
          setKey("")
        }}
        className="grid grid-cols-2 gap-2 sm:grid-cols-3"
      >
        {aiChoices.map((item) => (
          <RadioCard
            key={item.provider}
            value={item.provider}
            icon={<ProviderMark provider={item.provider} />}
            title={item.name}
            className="gap-2 px-2.5 py-2.5 text-[13px]"
          />
        ))}
      </RadioGroup>
      <SecretField
        label={choice.name + " key"}
        value={key}
        onChange={setKey}
        error={connect.refusal?.text}
        action={
          <Button
            variant="link"
            render={<a href={choice.keys} target="_blank" rel="noreferrer" />}
          >
            Get a key<ArrowUpRight aria-hidden="true" />
          </Button>
        }
      />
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
      <StepResult title="Provider added" onChange={() => setChanging(true)}>
        {result
          ? (
            <>
              <SettingsRow
                icon={<ProviderMark provider={result.provider} />}
                title={nameOf(result.provider)}
                hint="Choose its models in Console, under AI."
              />
              <SettingsRow icon={<WalletIcon />} title="Monthly limit">{format.money(result.monthlyLimit)}</SettingsRow>
            </>
          )
          : (
            <SettingsRow
              icon={<SparklesIcon />}
              title={summary ?? "AI"}
              hint="Choose its models in Console, under AI."
            />
          )}
      </StepResult>
    </StepBody>
  )
}
