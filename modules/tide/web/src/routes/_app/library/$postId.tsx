import { XPostId } from "@envoyos/tide-domain/Ids"
import { createFileRoute } from "@tanstack/react-router"
import * as Schema from "effect/Schema"
import { useMemo } from "react"
import { accountsAtom } from "../../../atoms/accounts.ts"
import { postAtom } from "../../../features/library/atoms/library.ts"
import { PostMissing, PostScreen } from "../../../features/library/screens/PostScreen.tsx"
import { MemorySection } from "../../../features/memory/components/MemorySection.tsx"
import { preload } from "../../../lib/atomRegistry.ts"
import { pageTitle } from "../../../lib/documentHead.ts"

const isPostId = Schema.is(XPostId)

export const Route = createFileRoute("/_app/library/$postId")({
  head: () => ({ meta: [{ title: pageTitle("Post") }] }),
  loader: ({ params }) => isPostId(params.postId) ? preload([postAtom(params.postId), accountsAtom]) : undefined,
  component: PostRoute
})

// The post's memory comes from the memory feature: the route composes it into the post's page.
function PostRoute() {
  const { postId } = Route.useParams()
  const memory = useMemo(
    () => isPostId(postId) ? <MemorySection scope="post" postId={postId} /> : undefined,
    [postId]
  )
  return isPostId(postId) ? <PostScreen id={postId} memory={memory} /> : <PostMissing />
}
