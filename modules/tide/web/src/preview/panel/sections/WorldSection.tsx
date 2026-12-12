import type { SuggestionKind } from "@envoyos/tide-domain/suggestions/Kinds"
import { NativeSelect, NativeSelectOption } from "@envoyos/tide-ui/native-select"
import { type ChangeEvent, useCallback, useState } from "react"
import { finishExperiment, openWindow, raiseHealthFlag, someoneWaits } from "../../world/growthActions.ts"
import { makeUnsure, missCycles, startCycle } from "../../world/session.ts"
import {
  addEmptyAccount,
  ARRIVALS,
  arriveSuggestion,
  clearInbox,
  publishNext,
  setCapture
} from "../../world/toggles.ts"
import { Act, Choice, Group, Toggle, usePreview } from "../controls.tsx"

const KINDS = Object.keys(ARRIVALS) as ReadonlyArray<SuggestionKind>

type CaptureState = "fresh" | "stale" | "never"

const CAPTURE_STATES: ReadonlyArray<{ readonly value: CaptureState; readonly label: string }> = [
  { value: "fresh", label: "Minutes ago" },
  { value: "stale", label: "3 days ago" },
  { value: "never", label: "Never" }
]

const DAY = 86_400_000

export function WorldSection() {
  const store = usePreview()
  const { world } = store
  const [account, setAccount] = useState("first")
  const [kind, setKind] = useState<SuggestionKind>("reply")

  // Counted from when the tab opened: the panel's own changes are made after it.
  const captured = world.accounts[0]?.lastCaptureAt ?? null
  const capture: CaptureState = captured === null ? "never" : world.now - captured > DAY ? "stale" : "fresh"
  const waiting = world.suggestions.filter((record) => record.suggestion.status === "proposed").length
  const scheduled = world.suggestions.filter((record) => record.suggestion.status === "scheduled").length

  const pickAccount = useCallback((event: ChangeEvent<HTMLSelectElement>) => setAccount(event.target.value), [])
  const pickKind = useCallback(
    (event: ChangeEvent<HTMLSelectElement>) => setKind(event.target.value as SuggestionKind),
    []
  )
  const arrive = useCallback(
    () => store.act(arriveSuggestion(account === "first" ? null : account, kind, Date.now())),
    [store, account, kind]
  )
  const drip = useCallback((on: boolean) => store.set("drip", on), [store])
  const changeCapture = useCallback((state: CaptureState) => store.act(setCapture(state, Date.now())), [store])
  const refuse = useCallback((on: boolean) => store.set("refuseMoves", on), [store])
  const dismissAll = useCallback(() => store.act(clearInbox()), [store])
  const publish = useCallback(() => store.act(publishNext(Date.now())), [store])
  const addAccount = useCallback(() => store.act(addEmptyAccount()), [store])
  const cycle = useCallback(() => store.act(startCycle(Date.now())), [store])
  const unsure = useCallback(() => store.act(makeUnsure(Date.now())), [store])
  const miss = useCallback(() => store.act(missCycles(Date.now())), [store])
  const window = useCallback(() => store.act(openWindow(Date.now())), [store])
  const wait = useCallback(() => store.act(someoneWaits(Date.now())), [store])
  const finish = useCallback(() => store.act(finishExperiment(Date.now())), [store])
  const flag = useCallback(() => store.act(raiseHealthFlag(Date.now())), [store])
  const running = world.growth.experiments.some((record) => record.experiment.status === "running")
  // The models' status reads again over a restarted live stream.
  const spendAll = useCallback((on: boolean) => {
    store.set("outOfBudget", on)
    store.bounce()
  }, [store])
  const failAsk = useCallback((on: boolean) => store.set("askFails", on), [store])
  const turnOff = useCallback((on: boolean) => {
    store.set("modelsOff", on)
    store.bounce()
  }, [store])

  return (
    <>
      <Group title="New suggestions" hint="Arrives over the live stream, as tide or an agent would send it.">
        <div className="grid grid-cols-2 gap-2">
          <NativeSelect size="sm" aria-label="Account" value={account} onChange={pickAccount}>
            <NativeSelectOption value="first">First account</NativeSelectOption>
            {world.accounts.map((record) => (
              <NativeSelectOption key={record.account.id} value={record.account.id}>
                @{record.account.handle}
              </NativeSelectOption>
            ))}
          </NativeSelect>
          <NativeSelect size="sm" aria-label="Kind" value={kind} onChange={pickKind}>
            {KINDS.map((each) => <NativeSelectOption key={each} value={each}>{ARRIVALS[each]}</NativeSelectOption>)}
          </NativeSelect>
        </div>
        <Act value={null} run={arrive} disabled={world.accounts.length === 0}>Send one now</Act>
        <Toggle checked={store.settings.drip} onChange={drip}>One every 30 seconds</Toggle>
      </Group>
      <Group title="The session" hint="See the session header, questions and learning updates in Suggestions.">
        <div className="flex flex-wrap gap-2">
          <Act value={null} run={cycle} disabled={world.accounts.length === 0}>Start a cycle</Act>
          <Act value={null} run={unsure} disabled={waiting === 0}>Make a match unsure</Act>
          <Act value={null} run={miss} disabled={world.cycles.length === 0}>Miss the cycles</Act>
        </div>
      </Group>
      <Group
        title="Growth"
        hint="See reply windows and health alerts in Suggestions, waiting replies in People and experiments in Growth."
      >
        <div className="flex flex-wrap gap-2">
          <Act value={null} run={window} disabled={world.accounts.length === 0}>Open a reply window</Act>
          <Act value={null} run={wait} disabled={world.accounts.length === 0}>Someone is waiting</Act>
          <Act value={null} run={finish} disabled={!running}>Finish the experiment</Act>
          <Act value={null} run={flag} disabled={world.accounts.length === 0}>Raise a health flag</Act>
        </div>
      </Group>
      <Group title="Ask and the models" hint="See Ask responses, the meter in Suggestions and AI settings.">
        <Toggle checked={store.settings.outOfBudget} onChange={spendAll}>Run out of budget</Toggle>
        <Toggle checked={store.settings.askFails} onChange={failAsk}>Ask fails</Toggle>
        <Toggle checked={store.settings.modelsOff} onChange={turnOff}>Models off (no key)</Toggle>
      </Group>
      <Group title="Captures" hint="Suggestions shows when an account needs a fresh capture.">
        <Choice<CaptureState> label="Last capture" value={capture} options={CAPTURE_STATES} onChange={changeCapture} />
      </Group>
      <Group title="Moves" hint="Refused moves fail after a moment with a conflict, so the screens roll back.">
        <Toggle checked={store.settings.refuseMoves} onChange={refuse}>Refuse every move</Toggle>
      </Group>
      <Group title="Suggestions, plan and accounts">
        <div className="flex flex-wrap gap-2">
          <Act value={null} run={dismissAll} disabled={waiting === 0}>Dismiss all {waiting} waiting</Act>
          <Act value={null} run={publish} disabled={scheduled === 0}>Post the next scheduled one</Act>
          <Act value={null} run={addAccount}>Add an account with nothing captured</Act>
        </div>
      </Group>
    </>
  )
}
