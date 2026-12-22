/**
 * Avatar example: without an image, each name gets its initials and a color derived from it.
 * @stability unstable
 * @since 0.0.1
 */
import { Avatar } from "@envoyos/ui/avatar"

const PEOPLE = [
  "Priya Nair",
  "Tomás Reyes",
  "Mira Okafor",
  "Leila Haddad",
  "Kenji Watanabe",
  "Sofia Lindqvist",
  "Owen Brandt"
] as const

/**
 * Without an image, each name gets its initials and a color derived from it.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function FallbackColors() {
  return PEOPLE.map((name) => <Avatar key={name} name={name} />)
}
