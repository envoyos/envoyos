/**
 * Monitoring from one Axiom token.
 * @stability unstable
 * @since 0.0.1
 */
import { axiomPermissions, type SetupState } from "@envoyos/protocol/Setup"
import { Disclosure } from "@envoyos/ui/collapsible"
import { ActivityIcon } from "@envoyos/ui/icons"
import { SettingsRow } from "@envoyos/ui/settings-list"
import { Exit, Redacted } from "effect"
import { useState } from "react"

import { connectAxiom } from "./SetupAtoms.ts"
import { isSettled, providerLinks, stepOf } from "./SetupModel.ts"
import { useSetupWrite } from "./SetupRequests.ts"
import { Permissions, ProviderLink, SecretField, StepBody, StepForm, StepResult, ValueField } from "./StepParts.tsx"

const signals = ["logs", "traces", "metrics"] as const
const labels = { logs: "Logs", traces: "Traces", metrics: "Metrics" }

// The names the server uses on its own. A dataset that exists is reused, so an owner can point at their own.
const datasets = { logs: "envoyos-logs", traces: "envoyos-traces", metrics: "envoyos-metrics" }

function TokenForm({ onReady }: { readonly onReady: () => void }) {
  const connect = useSetupWrite(connectAxiom)
  const [token, setToken] = useState("")
  const [names, setNames] = useState(datasets)

  return (
    <StepForm
      action="Connect"
      pending={connect.pending}
      ready={!!token.trim() && signals.every((signal) => names[signal])}
      submit={() =>
        connect.submit({ token: Redacted.make(token.trim()), datasets: names }).then((exit) => {
          if (Exit.isSuccess(exit)) onReady()
        })}
    >
      <ProviderLink href={providerLinks.axiom}>Create a token on Axiom</ProviderLink>
      <Permissions items={Object.values(axiomPermissions)} />
      <SecretField label="Axiom token" value={token} onChange={setToken} error={connect.refusal?.text} />
      <Disclosure label="Dataset names">
        {signals.map((signal) => (
          <ValueField
            key={signal}
            label={labels[signal]}
            value={names[signal]}
            onChange={(value) => setNames((current) => ({ ...current, [signal]: value.trim() }))}
          />
        ))}
      </Disclosure>
    </StepForm>
  )
}

const regions: Readonly<Record<string, string>> = {
  "us-east-1.aws.edge.axiom.co": "Stored in the United States",
  "eu-central-1.aws.edge.axiom.co": "Stored in the European Union"
}

/**
 * The Axiom step.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function AxiomStep({ state }: { readonly state: typeof SetupState.Type }) {
  const [changing, setChanging] = useState(false)
  const step = stepOf(state, "axiom")

  if (changing || !isSettled(step)) return <TokenForm onReady={() => setChanging(false)} />

  return (
    <StepBody>
      <StepResult title="Ready" onChange={() => setChanging(true)}>
        <SettingsRow
          icon={<ActivityIcon />}
          title="Logs, traces and metrics"
          hint={step.summary && (regions[step.summary] ?? step.summary)}
        />
      </StepResult>
    </StepBody>
  )
}
