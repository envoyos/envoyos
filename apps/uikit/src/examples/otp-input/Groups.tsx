/**
 * OTP input example: a four-digit PIN and a code in three pairs.
 * @stability unstable
 * @since 0.0.1
 */
import { OTPInput } from "@envoyos/ui/otp-input"

const PIN = [4] as const

const PAIRS = [2, 2, 2] as const

/**
 * A four-digit PIN and a code in three pairs.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Groups() {
  return (
    <div className="flex flex-col items-center gap-6">
      <OTPInput groups={PIN} aria-label="PIN" />
      <OTPInput groups={PAIRS} aria-label="Pairing code" />
    </div>
  )
}
