import { useTablePreferences } from "@envoyos/react/TablePreferences"
import type { SuggestionKind } from "@envoyos/tide-domain/suggestions/Kinds"
import { DataTable, dataTableColumns, Highlight } from "@envoyos/tide-ui/data-table"
import { compactCount } from "@envoyos/tide-ui/tide/figure"
import { Link } from "@tanstack/react-router"
import { ImageIcon, SparklesIcon, VideoIcon } from "lucide-react"
import { useMemo } from "react"
import type { PostRow } from "../model/table.ts"

const KIND: Readonly<Record<SuggestionKind, string>> = {
  reply: "Reply",
  mentionReply: "Reply",
  post: "Post",
  thread: "Thread",
  quote: "Quote",
  videoIdea: "Video idea",
  visual: "Visual",
  article: "Article"
}
const PERCENT = new Intl.NumberFormat("en", { style: "percent", maximumFractionDigits: 1 })

// A missing figure sorts below every real one and shows as a dash.
const orMissing = (value: number | null) => value ?? -1
const Count = ({ value }: { readonly value: number }) =>
  value < 0 ? <span className="text-fg-subtle">–</span> : <span className="tabular">{compactCount(value)}</span>

function PostTitle({ row }: { readonly row: PostRow }) {
  const params = useMemo(() => ({ postId: row.id }), [row.id])
  const media = row.card.post.media[0]?.kind
  return (
    <Link
      to="/growth/posts/$postId"
      params={params}
      className="flex min-w-0 items-center gap-1.5 rounded-sm decoration-fg-faint underline-offset-2 focus-ring hover:underline"
    >
      {media === undefined ? null : media === "photo" ?
        <ImageIcon aria-label="With images" className="size-3.5 shrink-0 text-fg-subtle" /> :
        <VideoIcon aria-label="With video" className="size-3.5 shrink-0 text-fg-subtle" />}
      <span className="line-clamp-2 max-w-[24rem] whitespace-normal font-medium text-fg [overflow-wrap:anywhere]">
        <Highlight text={row.text} />
      </span>
    </Link>
  )
}

const helper = dataTableColumns<PostRow>()
const getRowId = (row: PostRow) => row.id
const HIDDEN = ["after24h", "after72h", "from", "bookmarks"]
const INTERACTIONS = ["likes", "replies", "reposts", "bookmarks"] as const
const INITIAL_SORT = [{ id: "posted", desc: true }] as const

/** The table's columns, dates in `timeZone`. */
const columnsIn = (timeZone: string) => {
  const dates = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23"
  })
  return helper.columns([
    helper.accessor("text", {
      header: "Post",
      enableSorting: false,
      cell: ({ row }) => <PostTitle row={row.original} />
    }),
    helper.accessor("postedAt", {
      id: "posted",
      header: "Posted",
      sortFn: "basic",
      enableGlobalFilter: false,
      cell: ({ getValue }) => <span className="text-fg-muted tabular">{dates.format(getValue())}</span>
    }),
    helper.accessor((row) => orMissing(row.impressions), {
      id: "impressions",
      header: "Impressions",
      sortFn: "basic",
      enableGlobalFilter: false,
      cell: ({ getValue }) => <Count value={getValue()} />
    }),
    ...INTERACTIONS.map((key) =>
      helper.accessor((row) => row.interactions[key], {
        id: key,
        header: key[0]!.toUpperCase() + key.slice(1),
        sortFn: "basic",
        enableGlobalFilter: false,
        cell: ({ getValue }) => <Count value={getValue()} />
      })
    ),
    helper.accessor((row) => orMissing(row.after24h), {
      id: "after24h",
      header: "At 24h",
      sortFn: "basic",
      enableGlobalFilter: false,
      cell: ({ getValue }) => <Count value={getValue()} />
    }),
    helper.accessor((row) => orMissing(row.after72h), {
      id: "after72h",
      header: "At 72h",
      sortFn: "basic",
      enableGlobalFilter: false,
      cell: ({ getValue }) => <Count value={getValue()} />
    }),
    helper.accessor((row) => orMissing(row.rate), {
      id: "engaged",
      header: "Engaged",
      sortFn: "basic",
      enableGlobalFilter: false,
      cell: ({ row }) =>
        row.original.engagements === null ?
          <span className="text-fg-subtle">–</span> :
          (
            <span className="tabular">
              {compactCount(row.original.engagements)}
              {row.original.rate === null ?
                null :
                <span className="text-fg-muted">{` (${PERCENT.format(row.original.rate)})`}</span>}
            </span>
          )
    }),
    helper.accessor((row) => (row.source === null ? "" : KIND[row.source.kind]), {
      id: "from",
      header: "From",
      enableGlobalFilter: false,
      cell: ({ row }) =>
        row.original.source === null ?
          <span className="text-fg-subtle">Written on X</span> :
          (
            <span className="inline-flex items-center gap-1.5 text-accent-700 dark:text-accent">
              <SparklesIcon aria-hidden="true" className="size-3.5" />
              <span>
                {KIND[row.original.source.kind]}
                {row.original.source.edited ? <span className="text-fg-muted">, edited</span> : null}
              </span>
            </span>
          )
    })
  ])
}

/**
 * The account's posts as a table (phone: a card per post): impressions now and at 24 and 72 hours, how many engaged
 * and the rate, and the suggestion it came from. Every column sorts; the post opens its story.
 */
export function PostsTable({
  rows,
  timeZone,
  loading = false
}: {
  readonly rows: ReadonlyArray<PostRow>
  readonly timeZone: string
  readonly loading?: boolean
}) {
  const columns = useMemo(() => columnsIn(timeZone), [timeZone])

  const preferences = useTablePreferences("growth.posts")
  return (
    <DataTable
      preferences={preferences}
      data={rows}
      columns={columns}
      getRowId={getRowId}
      label="Your posts"
      searchPlaceholder="Search your posts"
      initialSorting={INITIAL_SORT}
      initialHidden={HIDDEN}
      pageSize={10}
      loading={loading}
      {...(rows.length > 12 ? { virtualHeight: 600 } : {})}
    />
  )
}
