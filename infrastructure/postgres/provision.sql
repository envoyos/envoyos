SELECT 'CREATE DATABASE engine'
WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = 'engine')
\gexec

BEGIN;

SELECT format('CREATE ROLE %I LOGIN', name)
FROM (VALUES ('runtime'), ('migrator'), ('engine')) AS roles(name)
WHERE NOT EXISTS (SELECT FROM pg_roles WHERE rolname = name)
\gexec

REVOKE ALL ON DATABASE postgres, template1, workspace, engine FROM PUBLIC;
GRANT CONNECT ON DATABASE workspace TO runtime;
GRANT CONNECT, CREATE ON DATABASE workspace TO migrator;
GRANT CONNECT, CREATE ON DATABASE engine TO engine;

REVOKE ALL ON SCHEMA public FROM PUBLIC;
GRANT USAGE ON SCHEMA public TO runtime, migrator;

CREATE EXTENSION IF NOT EXISTS vector WITH SCHEMA public;
CREATE EXTENSION IF NOT EXISTS pg_trgm WITH SCHEMA public;

ALTER ROLE runtime IN DATABASE workspace SET search_path = pg_catalog, public;
ALTER ROLE migrator IN DATABASE workspace SET search_path = pg_catalog, public;

COMMIT;

\connect engine

BEGIN;

REVOKE ALL ON SCHEMA public FROM PUBLIC;
CREATE SCHEMA IF NOT EXISTS engine AUTHORIZATION engine;
ALTER ROLE engine IN DATABASE engine SET search_path = engine;

COMMIT;
