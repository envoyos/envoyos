/**
 * A record or page that does not exist, shown inside the shell with a way back.
 * @stability unstable
 * @since 0.0.1
 */
import { buttonVariants } from "@envoyos/ui/button"
import { Empty } from "@envoyos/ui/empty"
import { Search } from "@envoyos/ui/icons"

/**
 * Say what is missing and link back to where it would be listed. The navigation stays, so the owner is never left
 * on a dead end. It shows an icon rather than a drawing: the shell's catch-all route loads it, and a drawing there
 * would split the illustration base into one more landing file.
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
        icon={<Search />}
        title={title}
        description={description}
        actions={<a className={buttonVariants({ variant: "secondary", size: "sm" })} href={back.href}>{back.label}</a>}
      />
    </div>
  )
}
