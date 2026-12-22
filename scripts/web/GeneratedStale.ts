/**
 * A checked-in generated file no longer matches its sources.
 * @stability unstable
 * @since 0.0.1
 */
import { Schema } from "effect"

/**
 * One or more generated files differ from what their sources produce. `message` names the command that regenerates
 * them, and `files` lists the files that differ.
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class GeneratedStale extends Schema.TaggedError<GeneratedStale>("@envoyos/scripts/web/GeneratedStale")(
  "GeneratedStale",
  {
    message: Schema.String,
    files: Schema.Array(Schema.String)
  }
) {}
