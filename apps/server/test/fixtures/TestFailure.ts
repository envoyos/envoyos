import { Schema } from "effect"

/** A deliberate failure a test injects to drive a rollback or an error path. `reason` names the scenario. */
export class TestFailure extends Schema.TaggedError<TestFailure>()("TestFailure", { reason: Schema.String }) {}
