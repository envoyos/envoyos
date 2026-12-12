import type { ActivityItem } from "@envoyos/tide-domain/activity/Activity"
import type { AccountRef } from "@envoyos/tide-ui/tide/account-avatar"
import { ActivityRow } from "@envoyos/tide-ui/tide/activity/activity-row"
import { useMemo } from "react"
import { PersonLink, usePostLink } from "../../../components/RouteLinks.tsx"

// What a row opens: its post in the library, or the person it followed.
function useRowLink(item: ActivityItem) {
  const post = "post" in item ? item.post : null
  const handle = item.kind === "action" && post === null ? item.person?.handle : undefined
  const postLink = usePostLink(post?.post.id)
  return useMemo(
    () => postLink ?? (handle === undefined ? undefined : <PersonLink handle={handle} />),
    [handle, postLink]
  )
}

/** A timeline row that opens what it is about in tide. */
export function LinkedActivityRow({ item, account }: { readonly item: ActivityItem; readonly account?: AccountRef }) {
  const link = useRowLink(item)
  return (
    <ActivityRow
      item={item}
      {...(account === undefined ? {} : { account })}
      {...(link === undefined ? {} : { link })}
    />
  )
}
