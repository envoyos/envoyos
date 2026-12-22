/**
 * Password input example: the small and large sizes.
 * @stability unstable
 * @since 0.0.1
 */
import { PasswordInput } from "@envoyos/ui/password-input"

/**
 * The small and large sizes.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Sizes() {
  return (
    <div className="flex w-full max-w-96 flex-col gap-4">
      <PasswordInput size="sm" placeholder="Passphrase" aria-label="Passphrase, small" />
      <PasswordInput size="lg" placeholder="Passphrase" aria-label="Passphrase, large" />
    </div>
  )
}
