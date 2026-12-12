import { Skeleton, SkeletonProvider } from "@envoyos/ui/skeleton"
import { Effect } from "effect"
import { useCallback, useState } from "react"
import {
  type CalendarDraft,
  type CalendarLink,
  type CalendarPost,
  PostCalendar
} from "../../examples/tide/calendar/post-calendar.tsx"

import { Note, Preview, Section } from "../../docs/kit.tsx"
import {
  BUSY_POSTS,
  CALENDAR_ACCOUNTS,
  LINKED_POSTS,
  LINKS,
  QUIET,
  REFUSED_ID,
  TRAY_DRAFTS,
  WEEK_POSTS
} from "../../docs/samples/calendar.ts"
import { DemoBar, useDemoState } from "../../docs/states.tsx"
import type { PageMeta } from "../../registry.ts"

export const meta: PageMeta = {
  title: "Calendar",
  group: "Planning",
  order: 1,
  lead:
    "The calendar opens on three days. Select the range to jump to a date or open the guide for the legend and shortcuts. Drag a scheduled post to move it, drag a draft in from the panel to schedule it.",
  uses: [
    "calendarcn",
    "motion",
    "date-fns",
    "torph",
    "web-haptics",
    "usehooks-ts",
    "@tanstack/react-hotkeys",
    "skullet"
  ]
}

const NONE: ReadonlyArray<never> = []

/** The example's server: answers after a beat, and refuses every move of one post. */
const answer = () => Effect.runPromise(Effect.sleep(450))

/** An example calendar that keeps its own posts, as the web app's atoms would. */
function Sample({
  initialPosts,
  initialDrafts,
  phone,
  shortcuts = false,
  loading = false,
  trayOpen = false,
  links
}: {
  readonly links?: ReadonlyArray<CalendarLink>
  readonly initialPosts: ReadonlyArray<CalendarPost>
  readonly initialDrafts: ReadonlyArray<CalendarDraft>
  readonly phone?: boolean
  readonly shortcuts?: boolean
  readonly loading?: boolean
  readonly trayOpen?: boolean
}) {
  const [posts, setPosts] = useState(initialPosts)
  const [drafts, setDrafts] = useState(initialDrafts)

  const onMove = useCallback(async (id: string, at: number) => {
    await answer()
    if (id === REFUSED_ID) throw new Error("Refused")
    setPosts((current) => current.map((post) => post.id === id ? { ...post, at } : post))
  }, [])

  const onSchedule = useCallback(async (draftId: string, at: number) => {
    await answer()
    const draft = drafts.find((candidate) => candidate.id === draftId)
    if (!draft) return
    setDrafts((current) => current.filter((candidate) => candidate.id !== draftId))
    setPosts((current) => [...current, { ...draft, at, state: "scheduled" }])
  }, [drafts])

  const onUnschedule = useCallback(async (id: string) => {
    await answer()
    const post = posts.find((candidate) => candidate.id === id)
    if (!post) return
    setPosts((current) => current.filter((candidate) => candidate.id !== id))
    setDrafts((current) => [...current, { id, accountId: post.accountId, text: post.text, original: post.original }])
  }, [posts])

  return (
    <PostCalendar
      posts={posts}
      drafts={drafts}
      accounts={CALENDAR_ACCOUNTS}
      quietHours={QUIET}
      loading={loading}
      defaultTrayOpen={trayOpen}
      shortcuts={shortcuts}
      {...(phone === undefined ? {} : { phone })}
      onMove={onMove}
      onSchedule={onSchedule}
      onUnschedule={onUnschedule}
      {...(links === undefined ? {} : { links })}
    />
  )
}

function Week() {
  const [state, control] = useDemoState(["ready", "loading", "empty"])
  return (
    <div className="flex w-full flex-col gap-4">
      <DemoBar>{control}</DemoBar>
      <div className="h-[680px] w-full overflow-hidden rounded-[10px] border border-hairline bg-bg">
        {state === "empty" ?
          <Sample key="empty" initialPosts={NONE} initialDrafts={NONE} shortcuts /> :
          (
            <Skeleton
              className="h-full *:h-full"
              data={state === "loading" ? null : WEEK_POSTS}
              sample={WEEK_POSTS}
              label="Loading the week"
            >
              {(posts) => <Sample key="week" initialPosts={posts} initialDrafts={TRAY_DRAFTS} shortcuts />}
            </Skeleton>
          )}
      </div>
    </div>
  )
}

export default function CalendarPage() {
  return (
    <SkeletonProvider>
      <Section
        title="Week"
        lead="No frame of its own: in the app it fills the window under the top bar. Moves snap to 15 minutes. Posts too close to another of the account's turn amber while you drag, a fourth original tints its day, and the quiet hours (tinted) hold a dragged post back."
      >
        <Preview stage="beige" height="xl" className="p-3 sm:p-6">
          <Week />
        </Preview>
        <Note>
          The launch thread's moves are refused in this example: it springs back and shakes. To schedule (or D) slides
          the drafts over the grid; a draft dragged out of it steps the panel aside. Double-click an empty slot to pick
          a draft for it. Click a draft, or focus it and press Enter, to place it with the arrow keys or a click on the
          grid. Pinch, or scroll with ⌘ or Ctrl held, to zoom the hours. Press ? for the shortcuts.
        </Note>
      </Section>

      <Section
        title="Drafts panel"
        lead="Open from the toolbar, it slides over the grid's right side. Drag a draft onto a day, or a scheduled post onto the panel to unschedule it. With the panel shut, a dragged post shows a drop zone at the bottom."
      >
        <Preview stage="beige" height="xl" className="p-3 sm:p-6">
          <div className="flex w-full flex-col gap-4">
            <DemoBar />
            <div className="h-[620px] w-full overflow-hidden rounded-[10px] border border-hairline bg-bg">
              <Sample initialPosts={WEEK_POSTS} initialDrafts={TRAY_DRAFTS} trayOpen />
            </div>
          </div>
        </Preview>
      </Section>

      <Section
        title="Busy"
        lead="A full day: scheduled posts tinted, published ones quieter, posts side by side, and a suggested time drawn as a dashed ghost."
      >
        <Preview stage="beige" height="xl" className="p-3 sm:p-6">
          <div className="flex w-full flex-col gap-4">
            <DemoBar />
            <div className="h-[620px] w-full overflow-hidden rounded-[10px] border border-hairline bg-bg">
              <Sample initialPosts={BUSY_POSTS} initialDrafts={NONE} />
            </div>
          </div>
        </Preview>
      </Section>

      <Section
        title="Linked posts"
        lead="Posts planned together, like a launch, its quote from another account and a recap, joined by a thin dashed line on the week; the list (phone, then List) shows each under the one before with then between them."
      >
        <Preview stage="beige" height="xl" className="p-3 sm:p-6">
          <div className="flex w-full flex-col gap-4">
            <DemoBar />
            <div className="h-[620px] w-full overflow-hidden rounded-[10px] border border-hairline bg-bg">
              <Sample initialPosts={LINKED_POSTS} initialDrafts={NONE} links={LINKS} />
            </div>
          </div>
        </Preview>
      </Section>

      <Section
        title="Phone"
        lead="Three days by default, a swipe to move one day, the drafts as a bottom sheet from the toolbar (tap a draft, then a time), and a list for the coming days."
      >
        <Preview stage="beige" height="xl">
          <div className="flex flex-col items-center gap-4">
            <DemoBar />
            <div className="h-[720px] w-[390px] max-w-full overflow-hidden rounded-[28px] border border-hairline bg-bg">
              <Sample initialPosts={WEEK_POSTS} initialDrafts={TRAY_DRAFTS} phone />
            </div>
          </div>
        </Preview>
      </Section>
    </SkeletonProvider>
  )
}
