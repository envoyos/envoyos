# Testing access contracts

Build deterministic grants for contract tests. Pass an explicit expiry and use the Effect test clock.

Import `@envoyos/testing/Access` inside the workspace. This package is private while the app contract is under development. Access checks use exact identifiers. They do not issue credentials or enforce quotas.
