/**
 * Easing example: a text morph that takes a kit curve and duration.
 * @stability unstable
 * @since 0.0.1
 */
import { useState } from "react"

import { Button } from "@envoyos/ui/button"
import { cssBezier, duration, ease } from "@envoyos/ui/lib/motion"
import { TextMorph } from "@envoyos/ui/text-morph"

const SWIFT = cssBezier(ease.swift)

/**
 * A text morph that takes a kit curve and duration.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function InTextMorph() {
  const [following, setFollowing] = useState(false)

  return (
    <Button variant="secondary" aria-pressed={following} onClick={() => setFollowing(!following)}>
      <TextMorph ease={SWIFT} duration={duration.fast * 1000}>{following ? "Following" : "Follow"}</TextMorph>
    </Button>
  )
}
