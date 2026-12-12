SELECT 'CREATE DATABASE envoyos_engine'
WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = 'envoyos_engine')
\gexec

BEGIN;

SELECT format('CREATE ROLE %I LOGIN', name)
FROM (VALUES ('envoyos_runtime'), ('envoyos_migrator'), ('envoyos_engine')) AS roles(name)
WHERE NOT EXISTS (SELECT FROM pg_roles WHERE rolname = name)
\gexec

REVOKE ALL ON DATABASE postgres, template1, envoyos, envoyos_engine FROM PUBLIC;
GRANT CONNECT ON DATABASE envoyos TO envoyos_runtime;
GRANT CONNECT, CREATE ON DATABASE envoyos TO envoyos_migrator;
GRANT CONNECT, CREATE ON DATABASE envoyos_engine TO envoyos_engine;

REVOKE ALL ON SCHEMA public FROM PUBLIC;
GRANT USAGE ON SCHEMA public TO envoyos_runtime, envoyos_migrator;

CREATE EXTENSION IF NOT EXISTS vector WITH SCHEMA public;
CREATE EXTENSION IF NOT EXISTS pg_trgm WITH SCHEMA public;

ALTER ROLE envoyos_runtime IN DATABASE envoyos SET search_path = pg_catalog, public;
ALTER ROLE envoyos_migrator IN DATABASE envoyos SET search_path = pg_catalog, public;

COMMIT;

\connect envoyos_engine

BEGIN;

REVOKE ALL ON SCHEMA public FROM PUBLIC;
CREATE SCHEMA IF NOT EXISTS envoyos_engine AUTHORIZATION envoyos_engine;
ALTER ROLE envoyos_engine IN DATABASE envoyos_engine SET search_path = envoyos_engine;

COMMIT;
