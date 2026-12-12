// Experiments as the preview makes them up: Heavy's first account has one running (questions against claims as an
// opening) and one finished (mornings against evenings), with the lesson it wrote when memory holds one. New person
// has none.
import { Experiment, ExperimentState } from "@envoyos/tide-domain/experiments/Experiment"
import type { AccountId, ExperimentId, MemoryId } from "@envoyos/tide-domain/Ids"
import * as DateTime from "effect/DateTime"
import { previewId } from "./ids.ts"
import { nextNumber } from "./sequence.ts"
import type { World } from "./World.ts"

const DAY = 86_400_000

/** An experiment and where it stands. */
export interface ExperimentRecord {
  experiment: Experiment
  state: ExperimentState
}

const RUNNING_STATE = new ExperimentState({
  arms: [
    {
      name: "Claim",
      posts: 4,
      open: 1,
      medianRelativeImpressions: 1,
      medianRelativeEngagement: 1,
      interval: null
    },
    {
      name: "Question",
      posts: 3,
      open: 2,
      medianRelativeImpressions: 1.3,
      medianRelativeEngagement: 1.4,
      interval: { diff: 0.3, low: -0.1, high: 0.8 }
    }
  ],
  due: false
})

/** Heavy's two experiments on `account`: a running one and a finished one with its lesson. */
export const heavyExperiments = (world: World, account: AccountId): Array<ExperimentRecord> => {
  const { now } = world
  const lesson = world.memory.find(({ entry }) => entry.kind === "lesson" && entry.status === "active")?.entry.id ??
    null
  return [
    {
      experiment: new Experiment({
        id: previewId("experiment", nextNumber(world)) as ExperimentId,
        accountId: account,
        question: "Do posts that open with a question reach further than a claim?",
        variable: "hook",
        arms: [{ name: "Claim", value: "a bold claim" }, { name: "Question", value: "a question" }],
        minPerArm: 6,
        status: "running",
        startedAt: DateTime.makeUnsafe(now - 9 * DAY),
        endsAt: DateTime.makeUnsafe(now + 12 * DAY),
        finishedAt: null,
        verdict: null,
        lessonId: null
      }),
      state: RUNNING_STATE
    },
    {
      experiment: new Experiment({
        id: previewId("experiment", nextNumber(world)) as ExperimentId,
        accountId: account,
        question: "Do evening posts beat morning ones?",
        variable: "time",
        arms: [{ name: "Morning", value: "morning" }, { name: "Evening", value: "evening" }],
        minPerArm: 6,
        status: "done",
        startedAt: DateTime.makeUnsafe(now - 40 * DAY),
        endsAt: DateTime.makeUnsafe(now - 10 * DAY),
        finishedAt: DateTime.makeUnsafe(now - 11 * DAY),
        verdict: "Evening posts reached about 1.6× the morning ones, clear over 6 posts each.",
        lessonId: lesson as MemoryId | null
      }),
      state: new ExperimentState({
        arms: [
          {
            name: "Morning",
            posts: 6,
            open: 0,
            medianRelativeImpressions: 0.8,
            medianRelativeEngagement: 0.9,
            interval: null
          },
          {
            name: "Evening",
            posts: 6,
            open: 0,
            medianRelativeImpressions: 1.4,
            medianRelativeEngagement: 1.3,
            interval: { diff: 0.6, low: 0.25, high: 1.05 }
          }
        ],
        due: false
      })
    }
  ]
}
