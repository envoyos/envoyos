/**
 * OTP input example: an invalid code and a disabled input.
 * @stability unstable
 * @since 0.0.1
 */
import { OTPInput } from "@envoyos/ui/otp-input"

/**
 * An invalid code and a disabled input.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function States() {
  return (
    <div className="flex flex-col items-center gap-6">
      <OTPInput aria-invalid defaultValue="482913" aria-label="Wrong code" />
      <OTPInput disabled aria-label="Disabled code" />
    </div>
  )
}
