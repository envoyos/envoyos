# Crypto

Node services use `@envoyos/crypto/Digest` to hash exact bytes or UTF-8 strings. Use `sha256Hex` for lowercase file checksums and `sha256Base64Url` for unpadded token digests and protocol fingerprints. The caller owns serialization. Changing either encoding invalidates stored comparisons.

Use `@envoyos/crypto/Random` for opaque tokens, installation secrets and local Compose passwords. Generate each credential separately. Keep the raw value out of logs. Use Node's `randomUUID()` directly for application-generated IDs.

Keep streaming hashes, webhook signatures, credential encryption, password derivation and provider-specific codes with their protocols. A content digest alone cannot authenticate a request.
