/**
 * Readable names for app events, per AGENTS.md: the topic `entry.created` reads "Entry created".
 * @stability unstable
 * @since 0.0.1
 */

/**
 * The words of `topic`, sentence case.
 * @stability unstable
 * @category formatting
 * @since 0.0.1
 */
export const eventLabel = (topic: string) => {
  const words = topic.split(/[._-]+/).filter(Boolean).join(" ")

  return words.charAt(0).toUpperCase() + words.slice(1)
}
