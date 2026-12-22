/**
 * A record or page that does not exist, shown inside the shell with a way back.
 * @stability unstable
 * @since 0.0.1
 */
import { buttonVariants } from "@envoyos/ui/button"
import { Empty } from "@envoyos/ui/empty"
import { IllustrationSearch } from "@envoyos/ui/illustrations/workspace"

/**
 * Say what is missing and link back to where it would be listed. The navigation stays, so the owner is never left
 * on a dead end.
 *
 * ```tsx
 * <NotFound
 *   title="We couldn’t find this run"
 *   description="It may have been deleted."
 *   back={{ href: href("runs"), label: "Back to runs" }}
 * />
 * ```
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function NotFound({ title, description, back }: {
  title: string
  description?: string
  back: { readonly href: string; readonly label: string }
}) {
  return (
    <div className="grid min-h-[min(45dvh,24rem)] place-items-center">
      <Empty
        level={2}
        illustration={<IllustrationSearch />}
        title={title}
        description={description}
        actions={<a className={buttonVariants({ variant: "secondary", size: "sm" })} href={back.href}>{back.label}</a>}
      />
    </div>
  )
}
