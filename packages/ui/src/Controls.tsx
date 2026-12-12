/**
 * Shared controls for system forms.
 * @stability unstable
 * @since 0.0.1
 */
import { Button as ButtonPrimitive } from "@ui-sdk/react/button"
import { Input as InputPrimitive } from "@ui-sdk/react/input"
import type { ComponentProps, ReactNode } from "react"

/**
 * Explicitly set type to submit inside a form.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function Button(
  { variant = "secondary", ...props }: ComponentProps<typeof ButtonPrimitive> & {
    variant?: "primary" | "secondary" | "danger"
  }
) {
  return <ButtonPrimitive type="button" data-variant={variant} {...props} />
}

/**
 * Pair with a visible label.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export const Input = InputPrimitive

/**
 * Single-task surface shared by sign-in and recipient flows.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="panel">
      <svg width="36" height="36" viewBox="0 0 36 36" aria-hidden="true">
        <circle cx="18" cy="18" r="17" fill="currentColor" />
        <path
          d="M7 21Q13 11 19 18T30 16M9 25Q14 18 19 23T28 22"
          fill="none"
          stroke="var(--surface)"
          strokeWidth="2.5"
        />
      </svg>
      <h1>{title}</h1>
      {children}
    </main>
  )
}
