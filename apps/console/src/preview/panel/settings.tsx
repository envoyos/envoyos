/**
 * The panel's Settings section: controls that put delivery channels and the Telegram link into any state the
 * Notifications and Settings screens show, each through an action from `actions/settings.ts`.
 * @stability unstable
 * @since 0.0.1
 */
import { dispatchAtom, stateAtom, worldOf } from "@envoyos/preview/PanelAtoms"
import { Act, Choice, type ChoiceOption, Group, RecordPicker, Row } from "@envoyos/preview/PanelControls"
import { useAtomSet, useAtomValue } from "@envoyos/react/Runtime"
import { useState } from "react"

import { disableChannel, registerChannel, setTelegram, setVerification, verifyChannel } from "../actions/settings.ts"
import { previewId } from "../ids.ts"
import type { TelegramState } from "../world/settings.ts"
import type { World } from "../world/World.ts"

const telegramStates: ReadonlyArray<ChoiceOption<TelegramState>> = [
  { value: "unconfigured", label: "No bot configured" },
  { value: "identity", label: "Token for another bot" },
  { value: "callback", label: "Updates sent elsewhere" },
  { value: "unlinked", label: "Not linked" },
  { value: "chat", label: "Chat not verified" },
  { value: "ready", label: "Ready" },
  { value: "unavailable", label: "Telegram unavailable" }
]

const codes: ReadonlyArray<ChoiceOption<"accept" | "refuse">> = [
  { value: "accept", label: "Accepted" },
  { value: "refuse", label: "Wrong" }
]

/**
 * The Settings section.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function SettingsSection() {
  const world = worldOf<World>(useAtomValue(stateAtom))
  const dispatch = useAtomSet(dispatchAtom("settings.choice"))
  const [chosen, pick] = useState<string | undefined>()
  const { channels } = world.settings
  const channel = channels.find((item) => item.id === chosen) ?? channels[0]
  const next = previewId("channel", 100 + channels.length)

  return (
    <Group title="Delivery" hint="Notifications lists the channels. A wrong code leaves a new channel unverified.">
      <Row label="Telegram">
        <Choice
          label="Telegram"
          value={world.settings.telegram}
          options={telegramStates}
          onChange={(state) => dispatch(setTelegram(state))}
        />
      </Row>
      <Row label="Verification codes">
        <Choice
          label="Verification codes"
          value={world.settings.verification ? "accept" : "refuse"}
          options={codes}
          onChange={(value) => dispatch(setVerification(value === "accept"))}
        />
      </Row>
      <Act
        entry={registerChannel(next, {
          label: "Backup email",
          destination: { kind: "email", address: "backup" + channels.length + "@example.com" }
        })}
      >
        Add an unverified email
      </Act>
      <RecordPicker
        label="Channel"
        records={channels}
        id={(item) => item.id}
        describe={(item) =>
          item.label + (item.disabled ? " (disabled)" : item.verified === null ? " (unverified)" : "")}
        value={channel?.id}
        onChange={pick}
      />
      {channel && (
        <div className="flex flex-wrap gap-2">
          <Act entry={verifyChannel(channel.id)}>Verify</Act>
          <Act entry={disableChannel(channel.id)} tone="danger">Disable</Act>
        </div>
      )}
    </Group>
  )
}
