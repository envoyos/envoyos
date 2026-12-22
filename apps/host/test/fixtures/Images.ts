/**
 * Container images the host tests share.
 */
/** The PostgreSQL image that test databases run, pinned to the digest in `infrastructure/compose.dev.yaml`. */
export const postgresImage =
  "pgvector/pgvector:1.0.0-pg19-trixie@sha256:982950097fbc56a7e66f3e2a064d767c7421bd58cf879d9ea1e4be403e2bb837"
