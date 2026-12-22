/**
 * The empty state every Console list and panel shows.
 * @stability unstable
 * @since 0.0.1
 */
import { buttonVariants } from "@envoyos/ui/button"
import { Empty } from "@envoyos/ui/empty"
import type { ReactNode } from "react"

/**
 * One static drawing or icon, a title, one sentence on why it is empty and the next action. `action` is a link to where the
 * owner can fill it; a screen whose next step is a button in the page passes `actions` instead.
 *
 * ```tsx
 * <EmptyState
 *   icon={<FolderIcon />}
 *   title="No storage in use yet"
 *   body="Apps get storage when you install them."
 *   action={{ label: "Add an app", href: href("applications") }}
 * />
 * ```
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function EmptyState({ illustration, icon, title, body, action, actions, level = 2 }: {
  illustration?: ReactNode
  /** In place of a drawing, for a screen whose chunk should not load the illustrations. */
  icon?: ReactNode
  title: string
  body?: string | undefined
  action?: { readonly label: string; readonly href: string } | undefined
  actions?: ReactNode
  level?: 2 | 3
}) {
  return (
    <div className="grid min-h-[min(45dvh,24rem)] place-items-center">
      <Empty
        level={level}
        illustration={illustration}
        icon={icon}
        title={title}
        description={body}
        actions={actions ??
          (action && (
            <a className={buttonVariants({ variant: "primary", size: "sm" })} href={action.href}>{action.label}</a>
          ))}
      />
    </div>
  )
}
