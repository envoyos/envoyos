/**
 * The version of tide's reading of X. Every capture and every row read from one records the version that read it, so
 * a parser fix can be followed by a rebuild of what an older version read (`reparse` with "below version N").
 *
 * @since 0.0.1
 */

/**
 * The parser's version. Raise it whenever a change reads captures differently: a new shape, a new operation, a fix.
 *
 * - 1: everything read before versions were recorded (up to 2026-12-11).
 * - 2: analytics pages' posts (`contentPageQuery`), a post's state only when the response says it, slim sightings
 *   that never erase a fuller one, actions' newer request names, failures recorded per operation.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const PARSER_VERSION = 2
