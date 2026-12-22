/**
 * A tinted inline message with an icon, a title, body text and an optional action.
 * @stability unstable
 * @since 0.0.1
 */
import type { ComponentProps, ReactNode } from "react"

import { cva, type VariantProps } from "class-variance-authority"
import { CircleAlertIcon, CircleCheckIcon, InfoIcon, TriangleAlertIcon } from "./icons.tsx"

import { cn } from "./lib/cn.ts"

/**
 * Class names for `Alert`. `tone` picks the tint and icon color, and defaults to `neutral`.
 * @stability unstable
 * @category styling
 * @since 0.0.1
 */
export const alertVariants = cva(
  "relative flex w-full flex-wrap items-start gap-x-2.5 gap-y-2 rounded-md px-3 py-2.5 text-[13px] leading-5",
  {
    variants: {
      tone: {
        neutral: "bg-bg-2 text-fg shadow-hairline [&_[data-slot=alert-icon]]:text-icon-strong",
        info: "bg-info-tint text-info-fg [&_[data-slot=alert-icon]]:text-info",
        // Light greens and ambers are too pale for an icon on their tint, so the icon takes the
        // text colour there; dark mode's brighter mains read fine.
        success:
          "bg-valid-tint text-valid-fg [&_[data-slot=alert-icon]]:text-valid-fg dark:[&_[data-slot=alert-icon]]:text-valid",
        warning:
          "bg-warning-tint text-warning-fg [&_[data-slot=alert-icon]]:text-warning-fg dark:[&_[data-slot=alert-icon]]:text-warning",
        danger: "bg-danger-tint text-danger-fg [&_[data-slot=alert-icon]]:text-danger"
      }
    },
    defaultVariants: { tone: "neutral" }
  }
)

type Tone = NonNullable<VariantProps<typeof alertVariants>["tone"]>

const ICONS: Record<Tone, typeof InfoIcon> = {
  neutral: InfoIcon,
  info: InfoIcon,
  success: CircleCheckIcon,
  warning: TriangleAlertIcon,
  danger: CircleAlertIcon
}

/**
 * Props for `Alert`. Every `div` prop passes through except `title`, which takes a node.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export type AlertProps =
  & Omit<ComponentProps<"div">, "title">
  & VariantProps<typeof alertVariants>
  & {
    readonly title?: ReactNode
    /** Replaces the tone's icon. `false` hides it. */
    readonly icon?: ReactNode | false
    /** A button or link on the right, like "Finish setup". */
    readonly action?: ReactNode
    /**
     * Makes the alert a live region, for one that appears or changes after the page loads. Danger
     * interrupts a screen reader; every other tone waits its turn.
     */
    readonly announce?: boolean
  }

/**
 * A message about the page. Text already on the page when it loads is read in order, so the alert is
 * only a live region when `announce` says it arrives later.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function Alert({ tone, title, icon, action, announce = false, className, children, ...props }: AlertProps) {
  const key = tone ?? "neutral"
  const Icon = ICONS[key]
  return (
    <div
      role={announce ? key === "danger" ? "alert" : "status" : undefined}
      {...props}
      className={cn(alertVariants({ tone }), className)}
    >
      {icon === false ? null : (
        <span data-slot="alert-icon" className="mt-px shrink-0 [&_svg]:size-[18px]">
          {icon ?? <Icon aria-hidden="true" strokeWidth={2.2} />}
        </span>
      )}
      <div className="flex min-w-[min(100%,10rem)] flex-1 basis-0 flex-col gap-0.5">
        {title ? <p className="font-semibold">{title}</p> : null}
        {children ? <div className="opacity-90">{children}</div> : null}
      </div>
      {/* In a narrow column the action wraps under the text, still on the trailing edge. */}
      {action ? <div className="-my-1 ms-auto shrink-0 self-center">{action}</div> : null}
    </div>
  )
}
