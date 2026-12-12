import { Link } from "@tanstack/react-router"
import { useMemo } from "react"

/**
 * A post's page in the library, as a link element. Components that open a post take it as their `link`, so it can
 * carry their own props (a class, a label); with no children it renders theirs.
 */
export function PostLink({ postId, ...props }: { readonly postId: string } & Record<string, unknown>) {
  const params = useMemo(() => ({ postId }), [postId])
  return <Link {...props} to="/library/$postId" params={params} />
}

/** A person's page, as a link element: see `PostLink`. */
export function PersonLink({ handle, ...props }: { readonly handle: string } & Record<string, unknown>) {
  const params = useMemo(() => ({ handle }), [handle])
  return <Link {...props} to="/people/$handle" params={params} />
}

/** The `link` that opens a post in the library, or nothing without a post. */
export function usePostLink(postId: string | undefined) {
  return useMemo(() => postId === undefined ? undefined : <PostLink postId={postId} />, [postId])
}

/** The `link` that opens a person's page. */
export function usePersonLink(handle: string) {
  return useMemo(() => <PersonLink handle={handle} />, [handle])
}
