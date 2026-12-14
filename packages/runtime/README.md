# Runtime access contracts

Check one operation against an installation grant using the Effect clock. Load current grants from a trusted source on each request.

Import `@envoyos/runtime/Access` inside the workspace. This package is private while the app contract is under development. Access checks use exact identifiers. They do not issue credentials or enforce quotas.
