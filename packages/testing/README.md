# Application test fixtures

Run application tests with Effect Vitest and its test clock. Use these modules in tests only.

1. Create an operation with installation, actor, app, capability and resource. Use `grantUntil(operation, expiresAt)` from `@envoyos/testing/Access` with an exclusive deadline in Unix milliseconds.
2. In an Effect test, yield `fixtures(principal, [grant])` from `@envoyos/testing/Fixtures`. Provide its layer to discovery and authorized operations. Undeclared fixture states default to NotConfigured.
3. The fixture clock starts at zero. Yield `fixture.set(name, state)`, `fixture.replaceGrants([])`, `fixture.advance(1000)` or `fixture.revoke` and repeat the same operation. Verify denied calls leave the resource untouched.

For an optional service, yield `provider(2)` and wrap operations with `model.call(effect)`. Toggle `model.outage(true)` to simulate downtime. Each attempted call consumes one unit until the limit. Later calls fail with QuotaExceeded. Read `model.remaining` to verify the count.

To assert a failure, pipe the effect through `expectFailure({ _tag: "Refused", reason: "Denied" })` from `@envoyos/testing/Failures`. It returns the matched failure, and it dies with `FailureMismatch` when the effect succeeds or fails with anything else.
