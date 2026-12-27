import { expect, it } from "@effect/vitest"
import { defaultFormatSettings, makeFormat } from "@envoyos/ui/format"

import { cronWords, recurrence } from "../../src/features/execution/model/recurrence.ts"

const format = makeFormat({ ...defaultFormatSettings, timeZone: "Asia/Calcutta" })

it.each([
  ["*/5 * * * *", "Every 5 minutes"],
  ["0 * * * *", "Every hour"],
  ["15 */6 * * *", "Every 6 hours at 15 past"],
  ["0 2 * * *", "Every day at 02:00"],
  ["30 9 * * 1-5", "Weekdays at 09:30"],
  ["0 8 * * 1,4", "Mondays and Thursdays at 08:00"],
  ["0 0 1 * *", "Every month on day 1 at 00:00"],
  ["0 0 1 1 *", undefined],
  ["0 9-17 * * *", undefined]
])("%s reads as %s", (expression, words) => {
  expect(cronWords(expression, format)).toBe(words)
})

it("names the time zone only when it is not the owner's, whichever name the zone goes by", () => {
  const nightly = (timezone: string) =>
    recurrence({ rule: { kind: "cron", expression: "0 2 * * *", timezone } }, format)

  expect(nightly("Asia/Kolkata")).toBe("Every day at 02:00")
  expect(nightly("Europe/Berlin")).toBe("Every day at 02:00, Berlin time")
})
