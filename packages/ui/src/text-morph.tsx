/**
 * Text that morphs between values, with the kit's easing and duration.
 * @stability unstable
 * @since 0.0.1
 */
import { TextMorph as TorphTextMorph, type TextMorphProps as TorphTextMorphProps } from "torph/react"

import { cssBezier, duration, ease } from "./lib/motion.ts"

const SNAPPY = cssBezier(ease.snappy)

/**
 * Props for `TextMorph`. Every torph option passes through.
 * @category components
 * @stability unstable
 * @since 0.0.1
 */
export type TextMorphProps = TorphTextMorphProps

/**
 * Morph the text in place when `children` changes, such as a label going from "Copy" to "Copied". It eases with
 * `ease.snappy` over `duration.reveal` unless `ease` or `duration` are given, and stays still under reduced motion.
 * @category components
 * @stability unstable
 * @since 0.0.1
 */
export function TextMorph({ ease = SNAPPY, duration: length = duration.reveal * 1000, ...props }: TextMorphProps) {
  return <TorphTextMorph ease={ease} duration={length} {...props} />
}
