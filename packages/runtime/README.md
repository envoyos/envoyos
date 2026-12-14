# Runtime access contracts

Check one operation against an installation grant using the Effect clock. Load current grants from a trusted source on each request.

Import `@envoyos/runtime/Access` inside the workspace. This package is private while the app contract is under development. Access checks use exact identifiers. They do not issue credentials or enforce quotas.

The runtime checks the SDK schemas before matching. Invalid grants are ignored. An invalid operation or a missing match fails with `AccessDenied`. The comparison uses every field of `Operation`. A grant expires at its deadline, including the exact millisecond.
