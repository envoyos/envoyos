import { useTablePreferences } from "@envoyos/react/TablePreferences"
import { DataTable, dataTableColumns } from "@envoyos/tide-ui/data-table"
import { compactCount } from "@envoyos/tide-ui/tide/figure"
import { Link } from "@tanstack/react-router"
import { useMemo } from "react"
import type { TopPost } from "../model/growth.ts"

const PERCENT = new Intl.NumberFormat("en", { style: "percent", maximumFractionDigits: 1 })

function PostTitle({ row }: { readonly row: TopPost }) {
  const params = useMemo(() => ({ postId: row.id }), [row.id])
  return (
    <Link
      to="/growth/posts/$postId"
      params={params}
      className="block max-w-[420px] truncate rounded-sm font-medium text-fg decoration-fg-faint underline-offset-2 focus-ring hover:underline"
    >
      {row.text === "" ? "A post with media" : row.text}
    </Link>
  )
}

const Count = ({ value }: { readonly value: number }) => <span className="tabular">{compactCount(value)}</span>

const helper = dataTableColumns<TopPost>()
const getRowId = (row: TopPost) => row.id
const INITIAL_SORT = [{ id: "impressions", desc: true }] as const

const COLUMNS = helper.columns([
  helper.accessor("text", {
    header: "Post",
    enableSorting: false,
    enableHiding: false,
    cell: ({ row }) => <PostTitle row={row.original} />
  }),
  helper.accessor("impressions", {
    header: "Impressions",
    sortFn: "basic",
    enableHiding: false,
    cell: ({ getValue }) => <Count value={getValue()} />
  }),
  helper.accessor("likes", {
    header: "Likes",
    sortFn: "basic",
    enableHiding: false,
    cell: ({ getValue }) => <Count value={getValue()} />
  }),
  helper.accessor("replies", {
    header: "Replies",
    sortFn: "basic",
    enableHiding: false,
    cell: ({ getValue }) => <Count value={getValue()} />
  }),
  helper.accessor("reposts", {
    header: "Reposts",
    sortFn: "basic",
    enableHiding: false,
    cell: ({ getValue }) => <Count value={getValue()} />
  }),
  helper.accessor((row) => row.rate ?? -1, {
    id: "rate",
    header: "Eng. rate",
    sortFn: "basic",
    enableHiding: false,
    cell: ({ getValue }) =>
      getValue() < 0 ?
        <span className="text-fg-subtle">–</span> :
        <span className="tabular">{PERCENT.format(getValue())}</span>
  })
])

/** The range's posts that reached furthest, each column sorting; a post opens its story in Results. */
export function TopPostsTable({ rows }: { readonly rows: ReadonlyArray<TopPost> }) {
  const preferences = useTablePreferences("growth.topPosts")
  return (
    <DataTable
      preferences={preferences}
      data={rows}
      columns={COLUMNS}
      getRowId={getRowId}
      label="Top posts"
      searchable={false}
      initialSorting={INITIAL_SORT}
      pageSize={10}
    />
  )
}
