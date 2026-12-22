/**
 * Separator example: a labeled rule between two groups of sign-in options.
 * @stability unstable
 * @since 0.0.1
 */
import { Button } from "@envoyos/ui/button"
import { Building2Icon, KeyRoundIcon, MailIcon } from "@envoyos/ui/icons"
import { Separator } from "@envoyos/ui/separator"
import { toast } from "@envoyos/ui/toast"

/**
 * A labeled rule between two groups of sign-in options.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function WithLabel() {
  return (
    <div className="flex w-full max-w-[360px] flex-col gap-4">
      <div className="flex flex-col gap-2">
        <Button variant="outline" block onClick={() => toast("Redirecting to your identity provider")}>
          <Building2Icon aria-hidden="true" />
          Continue with SSO
        </Button>
        <Button variant="outline" block onClick={() => toast("Continuing with a passkey")}>
          <KeyRoundIcon aria-hidden="true" />
          Continue with a passkey
        </Button>
      </div>
      <Separator label="or" />
      <Button
        block
        onClick={() => toast.success("Check your inbox", { description: "We sent a sign-in link to mira@example.com" })}
      >
        <MailIcon aria-hidden="true" />
        Email me a sign-in link
      </Button>
    </div>
  )
}
