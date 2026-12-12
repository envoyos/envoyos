#!/bin/sh
set -eu

if [ -t 0 ]; then
  echo 'Run provisioning without a terminal. Use docker compose run -T.' >&2
  exit 1
fi

export PGHOST=postgres PGDATABASE=envoyos PGCONNECT_TIMEOUT=5
PGPASSWORD=${PGPASSWORD:-$(cat /run/secrets/postgres_password)}
export PGPASSWORD

runtime=${ENVOYOS_RUNTIME_PASSWORD:-$(cat /run/secrets/runtime_password)}
migrator=${ENVOYOS_MIGRATOR_PASSWORD:-$(cat /run/secrets/migrator_password)}
engine=${ENVOYOS_ENGINE_PASSWORD:-$(cat /run/secrets/engine_password)}

if [ -z "$PGPASSWORD" ] || [ -z "$runtime" ] || [ -z "$migrator" ] || [ -z "$engine" ] ||
   [ "$runtime" = "$migrator" ] || [ "$runtime" = "$engine" ] || [ "$migrator" = "$engine" ] ||
   [ "$PGPASSWORD" = "$runtime" ] || [ "$PGPASSWORD" = "$migrator" ] || [ "$PGPASSWORD" = "$engine" ]; then
  echo 'PostgreSQL credentials must be nonempty and distinct.' >&2
  exit 1
fi

psql -Xw -v ON_ERROR_STOP=1 -f /provision/provision.sql

verify_login() {
  role=$1
  database=$2
  password=$3

  # A stopped run can leave a login without a password. Never rotate an existing one on restart.
  uninitialized=$(psql -XwAtc "SELECT rolpassword IS NULL FROM pg_authid WHERE rolname = '$role'")
  if [ "$uninitialized" = t ]; then
    printf '%s\n%s\n' "$password" "$password" | psql -Xw -c "\\password $role"
  fi

  PGPASSWORD="$password" psql -Xw -U "$role" -d "$database" -c 'SELECT current_user, current_database()'
}

verify_login envoyos_runtime envoyos "$runtime"
verify_login envoyos_migrator envoyos "$migrator"
verify_login envoyos_engine envoyos_engine "$engine"
