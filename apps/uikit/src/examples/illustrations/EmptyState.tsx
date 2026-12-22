/**
 * Illustrations example: a drawing at the top of an empty state.
 * @stability unstable
 * @since 0.0.1
 */
import { Empty } from "@envoyos/ui/empty"
import { IllustrationProjects } from "@envoyos/ui/illustrations/workspace"

/**
 * A drawing at the top of an empty state.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function EmptyState() {
  return (
    <Empty
      illustration={<IllustrationProjects />}
      title="Projects"
      description="Group related tasks and documents in a project."
      className="py-2"
    />
  )
}
