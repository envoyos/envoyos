/**
 * Telegram: the bot's token first, then the owner's chat once the bot runs.
 * @stability unstable
 * @since 0.0.1
 */
import type { SetupState } from "@envoyos/protocol/Setup"
import { InfoTip } from "@envoyos/ui/info-tip"
import { ProviderMark } from "@envoyos/ui/provider-mark"
import { SettingsRow } from "@envoyos/ui/settings-list"
import { Exit } from "effect"
import { useState } from "react"

import { stageProvider } from "./SetupAtoms.ts"
import { isSettled, providerLinks, stepOf } from "./SetupModel.ts"
import { useSetupWrite } from "./SetupRequests.ts"
import { ProviderLink, SecretField, StepBody, StepForm, StepResult } from "./StepParts.tsx"
import { TelegramChat } from "./TelegramChat.tsx"

function TokenForm({ onReady }: { readonly onReady: () => void }) {
  const stage = useSetupWrite(stageProvider)
  const [token, setToken] = useState("")

  return (
    <StepForm
      action="Connect"
      pending={stage.pending}
      ready={!!token.trim()}
      submit={() =>
        stage.submit({ provider: "telegram", fields: { token: token.trim() } }).then((exit) => {
          if (Exit.isSuccess(exit)) onReady()
        })}
    >
      <div className="flex items-center gap-2">
        <ProviderLink href={providerLinks.telegram}>Open BotFather</ProviderLink>
        <InfoTip label="How to make a bot">
          Send BotFather the message /newbot and pick a name. It answers with a token. Paste the token here.
        </InfoTip>
      </div>
      <SecretField
        label="Bot token"
        placeholder="From BotFather, after /newbot"
        value={token}
        onChange={setToken}
        error={stage.refusal?.text}
      />
    </StepForm>
  )
}

/**
 * The Telegram step.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function TelegramStep({ state }: { readonly state: typeof SetupState.Type }) {
  const [changing, setChanging] = useState(false)
  const step = stepOf(state, "telegram")
  const { status, summary } = step

  if (changing || !isSettled(step)) return <TokenForm onReady={() => setChanging(false)} />

  return (
    <StepBody>
      <StepResult title={status === "done" ? "Your bot is running" : "Ready"} onChange={() => setChanging(true)}>
        {status === "done" && state.telegram.configured
          ? <TelegramChat bot={state.telegram} />
          : (
            <SettingsRow
              icon={<ProviderMark provider="telegram" />}
              title={summary ?? "Telegram bot"}
              hint="You link your chat once it is saved."
            />
          )}
      </StepResult>
    </StepBody>
  )
}
