/**
 * A password field with a show or hide toggle and a Caps Lock hint.
 * @stability unstable
 * @since 0.0.1
 */
import {
  PasswordInput as PasswordInputRoot,
  PasswordInputControl,
  PasswordInputToggle
} from "@ui-sdk/react/password-input"
import { type ComponentProps, useId } from "react"

import { EyeIcon, EyeOffIcon } from "./icons.tsx"
import { fieldSurface } from "./input.tsx"
import { useUiLabels } from "./labels.tsx"
import { type ClassNameProp, cn } from "./lib/cn.ts"

const ICON =
  "absolute inset-0 m-auto transition-[opacity,scale,filter] duration-200 ease-snappy motion-reduce:transition-opacity"

// The toggle sits the same distance from the top, bottom and end of the well, and its radius is the
// well's minus that inset, so the corners nest at every size.
const SIZES = {
  sm: { root: "ps-3 pe-1", toggle: "size-5 rounded-xs [&_svg]:size-4" },
  md: { root: "ps-3 pe-1", toggle: "size-6 pointer-coarse:size-9 rounded-xs [&_svg]:size-4" },
  lg: { root: "ps-4 pe-1", toggle: "size-8 pointer-coarse:size-9 rounded-xs [&_svg]:size-[18px]" }
} as const

/**
 * Props for `PasswordInput`.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export type PasswordInputProps = ClassNameProp<ComponentProps<typeof PasswordInputRoot>> & {
  readonly placeholder?: string
  readonly id?: string
  readonly size?: "sm" | "md" | "lg"
  /** Names the field when there is no FieldLabel; it goes on the input, not the wrapper. */
  readonly "aria-label"?: string
  readonly "aria-describedby"?: string
  readonly "aria-invalid"?: boolean | "true" | "false"
}

/**
 * The eye crossfades and the field flips type; Caps Lock shows a quiet badge while focused, which the input names in
 * its description so screen readers hear it too.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function PasswordInput({
  className,
  placeholder,
  id,
  size = "md",
  "aria-label": label,
  "aria-describedby": describedBy,
  "aria-invalid": invalid,
  ...props
}: PasswordInputProps) {
  const labels = useUiLabels()
  const capsLock = useId()
  // The badge describes the input only while it shows, or readers would hear "Caps Lock" on every focus.
  const describe = (on: boolean) => {
    const ids = [describedBy, on ? capsLock : undefined].filter(Boolean).join(" ")

    return ids ? { "aria-describedby": ids } : {}
  }

  return (
    <PasswordInputRoot
      {...props}
      className={cn(
        fieldSurface({ size }),
        "group/password flex items-center gap-1",
        SIZES[size].root,
        className
      )}
    >
      {(field) => (
        <>
          <PasswordInputControl
            {...(id === undefined ? {} : { id })}
            {...(placeholder === undefined ? {} : { placeholder })}
            {...(label === undefined ? {} : { "aria-label": label })}
            {...describe(field.capsLock)}
            {...(invalid === undefined ? {} : { "aria-invalid": invalid })}
            className="h-full min-w-0 flex-1 bg-transparent tracking-[-0.011em] outline-none placeholder:text-fg-subtle data-visible:tracking-normal"
          />
          {field.capsLock ?
            (
              <span
                id={capsLock}
                className="inline-flex h-6 shrink-0 items-center rounded-full bg-warning-tint px-2 text-[11px] font-semibold whitespace-nowrap text-warning-fg"
              >
                {labels.capsLock ?? "Caps Lock"}
              </span>
            ) :
            null}
          <PasswordInputToggle
            className={cn(
              "relative grid shrink-0 place-items-center text-icon transition-[background-color,color,scale] duration-150 hover:bg-field-2 hover:text-ink focus-ring",
              "pointer-coarse:before:absolute pointer-coarse:before:inset-[min(0px,calc((100%-44px)/2))]",
              SIZES[size].toggle
            )}
          >
            {(state) => (
              <>
                <span className="sr-only">
                  {state.visible ? labels.hidePassword ?? "Hide password" : labels.showPassword ?? "Show password"}
                </span>
                <EyeIcon
                  aria-hidden="true"
                  className={cn(ICON, state.visible ? "scale-50 opacity-0 blur-[2px]" : "opacity-100")}
                />
                <EyeOffIcon
                  aria-hidden="true"
                  className={cn(ICON, state.visible ? "opacity-100" : "scale-50 opacity-0 blur-[2px]")}
                />
              </>
            )}
          </PasswordInputToggle>
        </>
      )}
    </PasswordInputRoot>
  )
}
