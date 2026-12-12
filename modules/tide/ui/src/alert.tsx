import type { ComponentProps, ReactNode } from "react"

import { cva, type VariantProps } from "class-variance-authority"
import { CircleAlertIcon, CircleCheckIcon, InfoIcon, TriangleAlertIcon } from "lucide-react"

import { cn } from "./lib/cn.ts"

export const alertVariants = cva(
  "relative flex w-full flex-wrap items-start gap-x-3 gap-y-3 rounded-xl px-4 py-3.5 text-[15px] leading-[21px]",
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

export type AlertProps =
  & Omit<ComponentProps<"div">, "title">
  & VariantProps<typeof alertVariants>
  & {
    readonly title?: ReactNode
    /** Replaces the tone's icon. `false` hides it. */
    readonly icon?: ReactNode | false
    /** A button or link on the right, like "Finish setup". */
    readonly action?: ReactNode
  }

/** Danger and warning interrupt screen readers; the rest wait their turn. */
export function Alert({ tone, title, icon, action, className, children, ...props }: AlertProps) {
  const key = tone ?? "neutral"
  const Icon = ICONS[key]
  const urgent = key === "danger" || key === "warning"
  return (
    <div
      {...props}
      role={urgent ? "alert" : "status"}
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
