import type { AgentSettings, Settings } from "@envoyos/tide-domain/settings/Settings"
import { Button } from "@envoyos/tide-ui/button"
import { Switch } from "@envoyos/tide-ui/switch"
import { SettingsRow } from "@envoyos/tide-ui/tide/settings/settings-section"
import { TimePicker } from "@envoyos/tide-ui/time-picker"
import { toast } from "@envoyos/tide-ui/toast"
import { BellIcon, ClockIcon, PlusIcon, SparklesIcon, XIcon } from "lucide-react"
import { useCallback, useMemo } from "react"
import { ChoiceSelect } from "../../../components/ChoiceSelect.tsx"
import { useSettingsChange } from "../hooks/useSettingsChange.ts"

const CLOCK = <ClockIcon />
const BELL = <BellIcon />
const SPARKLES = <SparklesIcon />
const ALERT_HOURS = [6, 8, 10, 12, 14, 18, 24, 36, 48] as const
const MOST_TIMES = 6

const keyOf = (minutes: number): string =>
  `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`
const minutesOf = (time: string): number => {
  const [hours = 0, minutes = 0] = time.split(":").map(Number)
  return hours * 60 + minutes
}

function CycleTime({ index, time, count, onTime, onRemove }: {
  readonly index: number
  readonly time: string
  readonly count: number
  readonly onTime: (index: number, time: string) => void
  readonly onRemove: (index: number) => void
}) {
  const change = useCallback((minutes: number) => onTime(index, keyOf(minutes)), [index, onTime])
  const remove = useCallback(() => onRemove(index), [index, onRemove])
  return (
    <div className="flex items-center gap-1">
      <TimePicker value={minutesOf(time)} onValueChange={change} size="sm" aria-label={`Cycle ${index + 1}`} />
      {count === 1 ?
        null :
        (
          <Button variant="ghost" size="icon-sm" aria-label={`Remove cycle ${index + 1}`} onClick={remove}>
            <XIcon aria-hidden="true" />
          </Button>
        )}
    </div>
  )
}

/**
 * When the agent's cycles run (T3 Code's automations are set to the same times, on the owner's clock), when to say a
 * cycle was missed, and whether the server's models fill in for a missed one. Each change saves at once.
 */
export function CycleSchedule({ saved }: { readonly saved: Settings }) {
  const { settings, change } = useSettingsChange(saved)
  const { agent } = settings
  const save = useCallback(async (next: AgentSettings, done: string) => {
    if (await change({ agent: next })) toast.success({ title: done })
  }, [change])

  const setTime = useCallback((index: number, time: string) => {
    const times = [...new Set(agent.cycleTimes.map((each, at) => at === index ? time : each))].toSorted()
    void save({ ...agent, cycleTimes: times }, "Cycle times saved")
  }, [agent, save])
  const removeTime = useCallback((index: number) => {
    void save({ ...agent, cycleTimes: agent.cycleTimes.filter((_, at) => at !== index) }, "Cycle times saved")
  }, [agent, save])
  const addTime = useCallback(() => {
    const free = Array.from({ length: 24 }, (_, hour) => keyOf(hour * 60)).find((time) =>
      !agent.cycleTimes.includes(time)
    )
    if (free !== undefined) {
      void save({ ...agent, cycleTimes: [...agent.cycleTimes, free].toSorted() }, "Cycle times saved")
    }
  }, [agent, save])
  const hoursMenu = useMemo(
    () =>
      [...new Set([...ALERT_HOURS, agent.missedCycleAlertHours])].toSorted((a, b) => a - b).map((hours) =>
        [String(hours), `${hours} hours`] as const
      ),
    [agent.missedCycleAlertHours]
  )
  const setHours = useCallback((hours: string) => {
    void save({ ...agent, missedCycleAlertHours: Number(hours) }, "Saved")
  }, [agent, save])
  const setFallback = useCallback((on: boolean) => {
    void save({ ...agent, fallbackCycle: on }, on ? "The fallback is on" : "The fallback is off")
  }, [agent, save])

  return (
    <>
      <SettingsRow
        icon={CLOCK}
        title="Cycle times"
        description="Match these times in T3 Code’s /tide-cycle automation."
        stack
      >
        <div className="flex flex-wrap items-center gap-2">
          {agent.cycleTimes.map((time, index) => (
            <CycleTime
              key={time}
              index={index}
              time={time}
              count={agent.cycleTimes.length}
              onTime={setTime}
              onRemove={removeTime}
            />
          ))}
          {agent.cycleTimes.length >= MOST_TIMES ? null : (
            <Button variant="ghost" size="sm" onClick={addTime}>
              <PlusIcon aria-hidden="true" />
              Add a time
            </Button>
          )}
        </div>
      </SettingsRow>
      <SettingsRow icon={BELL} title="Alert me after a missed cycle">
        <ChoiceSelect
          label="Hours"
          value={String(agent.missedCycleAlertHours)}
          choices={hoursMenu}
          onChange={setHours}
        />
      </SettingsRow>
      <SettingsRow
        icon={SPARKLES}
        title="Fallback cycle"
        description="Use AI to suggest replies if a cycle is missed."
      >
        <Switch aria-label="Fallback cycle" checked={agent.fallbackCycle} onCheckedChange={setFallback} />
      </SettingsRow>
    </>
  )
}
