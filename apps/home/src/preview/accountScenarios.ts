/**
 * The account preview's scenarios, kept apart from the preview screens so the sign-in route can list them without
 * loading them.
 * @stability unstable
 * @since 0.0.1
 */

/**
 * Available states in the preview panel.
 * @stability unstable
 * @category fixtures
 * @since 0.0.1
 */
export const scenarios = {
  auth: "Sign in",
  setup: "Set up workspace",
  invite: "Join a workspace",
  invitation: "Email verification",
  recover: "Recover access",
  passkeys: "Manage access",
  pairing: "Pair device",
  codes: "Recovery codes",
  denied: "Verification failed",
  limited: "Too many attempts",
  unavailable: "Server busy",
  signed: "Signed in"
} as const
