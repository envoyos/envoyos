# @envoyos/testing

## 0.1.0-beta.6

### Patch Changes

- @envoyos/sdk@0.1.0-beta.6

## 0.1.0-beta.5

### Patch Changes

- @envoyos/sdk@0.1.0-beta.5

## 0.1.0-beta.4

### Patch Changes

- @envoyos/sdk@0.1.0-beta.4

## 0.1.0-beta.3

### Minor Changes

- f3e068e: Assert expected failures by tag, and fake other apps in unit tests.
  
  - `Fixtures.provider(limit)` is now `Fixtures.limited(limit)`. `Fixtures.provider(contract, handlers)` now simulates another installed app from its generated contract for the runtime's `Apps` service, and answers like Core.
  - `fixtures` provides a test clock starting at zero and returns `advance` to move it and `replaceGrants` to change the principal's grants.
  - Add `@envoyos/testing/Failures`. `expectFailure(pattern)` requires a typed failure that matches a `_tag` and fields, or a string or `RegExp`, and succeeds with it. A pattern that names no failure of the effect does not compile. A success or another failure dies with `FailureMismatch`.
  - The `effect` peer range is now `>=4.2.1 <4.3.0`.
  
  Affected: `@envoyos/testing/Fixtures#provider`.

### Patch Changes

- 65979cd: Add `@envoyos/testing/Installed`, with `session()` for an installed session with branded ids and `issuer()`, a fake issuer that signs decisions so `installed()` works in tests without Core.
- Updated dependencies [33b261d]
- Updated dependencies [92ed51c]
- Updated dependencies [92ed51c]
- Updated dependencies [92ed51c]
- Updated dependencies [7182f2b]
- Updated dependencies [ef9fe72]
- Updated dependencies [1ea5f24]
- Updated dependencies [b298b8b]
- Updated dependencies [b0f96d1]
- Updated dependencies [0132a93]
  - @envoyos/sdk@0.1.0-beta.3

## 0.1.0-beta.2

### Patch Changes

- Updated dependencies [347b790]
- Updated dependencies [8f26505]
- Updated dependencies [96cd927]
- Updated dependencies [dd4c97f]
  - @envoyos/sdk@0.1.0-beta.2

## 0.1.0-beta.1

### Patch Changes

- @envoyos/sdk@0.1.0-beta.1

## 0.1.0-beta.0

### Minor Changes

- 3fc9b7c: Generate a standalone Journal with a PostgreSQL API and optional React interface. Separate the app libraries from private host features and verify them in an isolated install.
- 19f3531: Distribute five version-matched libraries with compiled exports, declarations and npm provenance. Verify signed archive integrity before promoting a release channel.

### Patch Changes

- Updated dependencies [74a4032]
- Updated dependencies [6ed9021]
- Updated dependencies [13e6993]
- Updated dependencies [3fc9b7c]
- Updated dependencies [9d222e8]
- Updated dependencies [ec2c03d]
- Updated dependencies [19f3531]
- Updated dependencies [cb33b7e]
- Updated dependencies [21c934b]
  - @envoyos/sdk@0.1.0-beta.0
