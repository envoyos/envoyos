# Content digests

Import `sha256Hex` from `@envoyos/crypto/Digest` in Node services. It hashes the exact bytes or UTF-8 string and returns lowercase hexadecimal. Callers own canonical serialization. Identity tokens, password handling and signing have separate format and key requirements.

Use Node’s `randomUUID()` directly for random identifiers. Keep database defaults on the column.
