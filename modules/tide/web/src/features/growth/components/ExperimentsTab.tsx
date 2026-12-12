import { useAtomRefresh, useAtomSet, useAtomValue } from "@effect/atom-react/Hooks"
import type { Account } from "@envoyos/tide-domain/accounts/Account"
import type { ExperimentDetail } from "@envoyos/tide-domain/api/ExperimentsApi"
import type { Experiment } from "@envoyos/tide-domain/experiments/Experiment"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle
} from "@envoyos/tide-ui/alert-dialog"
import { Skeleton } from "@envoyos/tide-ui/skeleton"
import { type ExperimentArmView, ExperimentCard } from "@envoyos/tide-ui/tide/growth/experiment-card"
import { LoadProblem } from "@envoyos/tide-ui/tide/load-problem"
import { toast } from "@envoyos/tide-ui/toast"
import { Link } from "@tanstack/react-router"
import { format } from "date-fns"
import * as DateTime from "effect/DateTime"
import * as Exit from "effect/Exit"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import { CircleSlashIcon, FlaskConicalIcon } from "lucide-react"
import { useCallback, useMemo, useState } from "react"
import { CardEmpty } from "../../../components/CardEmpty.tsx"
import { useNow } from "../../../hooks/useNow.ts"
import { abandonExperimentAtom, experimentAtom, experimentsAtom } from "../atoms/experiments.ts"
import { daysLeftWords, intervalWords, phaseOf, VARIABLE_WORDS } from "../model/experiments.ts"

const ICON = <FlaskConicalIcon />
const STOP = <CircleSlashIcon />
const MEDIAN = new Intl.NumberFormat("en", { maximumFractionDigits: 1, minimumFractionDigits: 1 })

const armsOf = (detail: ExperimentDetail): ReadonlyArray<ExperimentArmView> => {
  const { experiment, state } = detail
  const first = experiment.arms[0]?.name ?? ""
  return experiment.arms.map((arm, index) => {
    const seen = state.arms.find((each) => each.name === arm.name)
    const median = seen?.medianRelativeImpressions ?? null
    return {
      name: arm.name,
      value: arm.value,
      posts: seen?.posts ?? 0,
      target: experiment.minPerArm,
      open: seen?.open ?? 0,
      median: median === null ? null : `${MEDIAN.format(median)}× your median`,
      interval: index === 0 ? null : intervalWords(arm.name, first, seen?.interval ?? null)
    }
  })
}

function LessonLink({ experiment }: { readonly experiment: Experiment }) {
  const search = useMemo(
    () => ({ scope: "account" as const, account: experiment.accountId, kind: "lesson" as const }),
    [experiment.accountId]
  )
  return <Link to="/settings/memory" search={search}>See the lesson in memory</Link>
}

function Card({ experiment, now }: { readonly experiment: Experiment; readonly now: number }) {
  const detail = useAtomValue(experimentAtom(experiment.id))
  const retry = useAtomRefresh(experimentAtom(experiment.id))
  const abandon = useAtomSet(abandonExperimentAtom, { mode: "promiseExit" })
  const [confirming, setConfirming] = useState(false)
  const ask = useCallback(() => setConfirming(true), [])
  const confirm = useCallback(async () => {
    const exit = await abandon({ params: { id: experiment.id }, reactivityKeys: ["experiments"] })
    if (Exit.isSuccess(exit)) {
      toast.success({ title: "Experiment abandoned", description: "Its posts stay as they are." })
    } else {
      toast.error({
        title: "Couldn't abandon it",
        description: "It may have just finished. Try again in a moment."
      })
    }
  }, [abandon, experiment.id])
  const lesson = useMemo(
    () => experiment.lessonId === null ? undefined : <LessonLink experiment={experiment} />,
    [experiment]
  )

  if (AsyncResult.isFailure(detail)) return <LoadProblem onRetry={retry}>Couldn't load this experiment.</LoadProblem>
  if (!AsyncResult.isSuccess(detail)) {
    return (
      <Skeleton loading label="Loading the experiment">
        <div className="h-60" />
      </Skeleton>
    )
  }
  const phase = phaseOf(experiment, detail.value.state)
  const finished = experiment.finishedAt === null ? null : DateTime.toDate(experiment.finishedAt)
  const when = phase === "running" || phase === "due" ?
    daysLeftWords(experiment.endsAt.epochMilliseconds, now) :
    finished === null
    ? ""
    : `${phase === "done" ? "Finished" : "Stopped"} ${format(finished, "d MMM")}`
  return (
    <>
      <ExperimentCard
        question={experiment.question}
        variable={VARIABLE_WORDS[experiment.variable]}
        phase={phase}
        when={when}
        arms={armsOf(detail.value)}
        verdict={experiment.verdict}
        {...(lesson === undefined ? {} : { lesson })}
        {...(phase === "running" || phase === "due" ? { onAbandon: ask } : {})}
      />
      <AlertDialog open={confirming} onOpenChange={setConfirming}>
        <AlertDialogContent>
          <AlertDialogHeader icon={STOP}>
            <AlertDialogTitle>Abandon “{experiment.question}”?</AlertDialogTitle>
            <AlertDialogDescription>
              It stops counting and gets no verdict. Suggestions already made for it stay where they are.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogAction onClick={confirm}>Abandon experiment</AlertDialogAction>
            <AlertDialogCancel>Keep it running</AlertDialogCancel>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}

/**
 * Growth, Experiments for one account: running ones first, each with its arms, posts against what each needs, medians,
 * how each arm compares with the first, days left and Abandon; finished ones below with the verdict and the lesson.
 */
export function ExperimentsTab({ account }: { readonly account: Account }) {
  const experiments = useAtomValue(experimentsAtom(account.id))
  const retry = useAtomRefresh(experimentsAtom(account.id))
  const now = useNow(60_000)
  if (AsyncResult.isFailure(experiments)) {
    return <LoadProblem onRetry={retry}>Couldn't load your experiments.</LoadProblem>
  }
  if (!AsyncResult.isSuccess(experiments)) {
    return (
      <Skeleton loading label="Loading your experiments">
        <div className="h-60 rounded-[14px]" />
      </Skeleton>
    )
  }
  if (experiments.value.length === 0) {
    return (
      <div className="rounded-[14px] bg-bg shadow-card dark:bg-bg-2">
        <CardEmpty
          icon={ICON}
          title="No experiments yet"
          description="Ask your agent to compare two approaches, like opening with a question or a statement."
        />
      </div>
    )
  }
  const running = experiments.value.filter((experiment) => experiment.status === "running")
  const finished = experiments.value.filter((experiment) => experiment.status !== "running")
  return (
    <div className="flex flex-col gap-5">
      {running.length > 0 && (
        <section className="grid gap-3">
          <h2 className="text-[17px] font-semibold">In progress ({running.length})</h2>
          {running.map((experiment) => <Card key={experiment.id} experiment={experiment} now={now} />)}
        </section>
      )}
      {finished.length === 0 ? null : (
        <details open={running.length === 0}>
          <summary className="mb-3 cursor-pointer px-0.5 text-[17px] leading-6 font-semibold tracking-[-0.01em] text-fg">
            Finished ({finished.length})
          </summary>
          <div className="grid grid-cols-[minmax(0,1fr)] gap-5 xl:grid-cols-2">
            {finished.map((experiment) => <Card key={experiment.id} experiment={experiment} now={now} />)}
          </div>
        </details>
      )}
    </div>
  )
}
