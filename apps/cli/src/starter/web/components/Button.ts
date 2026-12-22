/**
 * The generated `web/src/components/Button.tsx` for apps without the UI kit. It takes the kit button's props.
 * @stability unstable
 * @since 0.0.1
 */

/**
 * The generated plain `Button.tsx` a custom app uses in place of the kit's button.
 * @internal
 */
export const plainButton = `import type { ComponentProps } from "react"

const variants = {
  primary: "bg-blue-700 text-white hover:bg-blue-800",
  secondary: "border border-current/30 hover:bg-current/10",
  ghost: "hover:bg-current/10",
  danger: "bg-red-700 text-white hover:bg-red-800"
}

export type ButtonProps = Omit<ComponentProps<"button">, "className"> & {
  readonly variant?: keyof typeof variants
  readonly loading?: boolean
}

export function Button({ variant = "primary", loading = false, disabled, type = "button", ...props }: ButtonProps) {
  return (
    <button
      {...props}
      type={type}
      disabled={disabled || loading}
      aria-busy={loading}
      className={"rounded-full px-3 py-1 text-sm font-medium disabled:opacity-50 " + variants[variant]}
    />
  )
}
`
