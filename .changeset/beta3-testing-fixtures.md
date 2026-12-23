---
"@envoyos/testing": minor
---

Assert expected failures by tag, and fake other apps in unit tests.

- `Fixtures.provider(limit)` is now `Fixtures.limited(limit)`. `Fixtures.provider(contract, handlers)` now simulates another installed app from its generated contract for the runtime's `Apps` service, and answers like Core.
- `fixtures` provides a test clock starting at zero and returns `advance` to move it and `replaceGrants` to change the principal's grants.
- Add `@envoyos/testing/Failures`. `expectFailure(pattern)` requires a typed failure that matches a `_tag` and fields, or a string or `RegExp`, and succeeds with it. A pattern that names no failure of the effect does not compile. A success or another failure dies with `FailureMismatch`.
- The `effect` peer range is now `>=4.2.1 <4.3.0`.

Affected: `@envoyos/testing/Fixtures#provider`.
