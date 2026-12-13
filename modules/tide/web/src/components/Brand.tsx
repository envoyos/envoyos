import { DropMark, Lockup as TideLockup } from "@envoyos/tide-ui/tide/logo"
import type { ComponentProps } from "react"

import { appName, brand } from "../lib/identity.ts"

export function AppMark({ size = 20, className }: { size?: number; className?: string }) {
  const src = brand?.logo ?? brand?.icon ?? brand?.logoDark
  if (!src) return <DropMark size={size} className={className ?? ""} />

  return (
    <span className={className}>
      <img
        alt=""
        src={src}
        width={size}
        height={size}
        className={brand?.logoDark ? "rounded object-contain dark:hidden" : "rounded object-contain"}
      />
      {brand?.logoDark && (
        <img
          alt=""
          src={brand.logoDark}
          width={size}
          height={size}
          className="hidden rounded object-contain dark:block"
        />
      )}
    </span>
  )
}

export function Lockup(props: ComponentProps<typeof TideLockup>) {
  if (appName === "tide" && !brand?.logo && !brand?.icon && !brand?.logoDark) return <TideLockup {...props} />

  return (
    <span className={"inline-flex min-w-0 items-center gap-2 text-lg font-semibold " + (props.className ?? "")}>
      <AppMark size={24} className="shrink-0" />
      <span className={"truncate " + (props.wordmarkClassName ?? "")}>{appName}</span>
    </span>
  )
}
