# @envoyos/crypto

Private. Hashing, random credentials and authenticated encryption for Node services. Core packages, the server, the host and the scripts import it. It runs on `node:crypto` and has no browser entry.

## Modules

- [Digest.ts](src/Digest.ts) (`@envoyos/crypto/Digest`): SHA-256 as `sha256Hex` for checksums and content addresses, `sha256Base64Url` for unpadded token digests and protocol fingerprints, and `sha256Base64` for Content-Security-Policy hashes. `digestsEqual` compares two encoded digests in constant time.
- [Random.ts](src/Random.ts) (`@envoyos/crypto/Random`): `opaqueToken` (32 random bytes, base64url) for tokens, `secretHex` (32 bytes, hex) for installation secrets and `developmentPassword` (24 bytes, hex) for local Compose passwords.
- [Seal.ts](src/Seal.ts) (`@envoyos/crypto/Seal`): `seal` and `open` with AES-256-GCM under a 32-byte key. Every sealed value is `version (1) | nonce (12) | ciphertext | tag (16)`, with version 1. Associated data is authenticated but not stored, so `open` needs the same bytes. `open` throws on a wrong key, wrong associated data, an unknown version or a short value.

## Rules

- The caller owns serialization. Hash exactly the bytes you store or send. Changing an encoding breaks every stored comparison.
- Generate each credential separately and keep raw values out of logs.
- Use Node's `randomUUID()` directly for IDs.
- Seal only values Core opens itself. Today these are vault records ([Vault.ts](../identity/src/Vault.ts)), queued owner requests ([Envelope.ts](../applications/src/Envelope.ts)), MCP refresh-token replay pairs and local file grants. A new format version must still open version 1 values.
- Webhook signatures, password hashing and provider-specific codes stay with their protocols. A digest alone never authenticates a request.

## Test

```sh
pnpm vitest run core/crypto
```

[Seal.test.ts](test/Seal.test.ts) opens a golden version 1 value. Keep it passing: stored values must still open after a change.
