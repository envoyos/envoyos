# Fixture contract

The Alpha and Beta test products share this contract with the server, the local edge and release rehearsal. It stays out of `@envoyos/api` and `@envoyos/protocol`, so production contracts carry no test routes.

- [Contract.ts](src/Contract.ts) declares the fixture HTTP group. The server mounts it only with `FIXTURES=true`.
- [Applications.ts](src/Applications.ts) lists the two fixture products for a domain.
- [Client.ts](src/Client.ts) builds the typed browser client the fixture sites use.

Keep this package browser-safe. The server image builds it, so add no dependency beyond Effect and the platform contracts.
