/**
 * The writes that confirm the owner from the account page.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { identityConfirm } from "@envoyos/api/Confirm"
import { confirmAtoms } from "@envoyos/client/ConfirmAtoms"

import { identityRuntime } from "./identity.ts"

/**
 * Confirm with a password or a passkey on the Home origin (`POST /identity/confirm`).
 *
 * @stability unstable
 * @category writes
 * @since 0.0.1
 */
export const homeConfirm = confirmAtoms(identityRuntime, identityConfirm)
