#!/bin/sh
set -eu
umask 077
begin_kit() {
  marker=$1
  touch /tmp/kit-start
  test ! -e "$marker/agent-busy" && test ! -e "$marker/updating.json" || { echo "Wait for updates to finish." >&2; exit 1; }
}
end_kit() {
  if [ -e "$marker/agent-busy" ] || [ "$marker/kit-required" -nt /tmp/kit-start ]; then
    echo "Configuration changed. Generate another kit." >&2
    exit 1
  fi
  touch "$marker/kit-saved"
  rm -f "$marker/kit-required"
}
case "${1:-}" in
  restore-kit|rotate) exec sh /maintenance/credentials.sh "$1" ;;
  keys) exec sh /maintenance/keys.sh ;;
  portable)
    chown postgres:postgres /archive /reports
    chmod 700 /archive
    chmod 755 /reports
    exec sh /provision/provision.sh ;;
  provision)
    PGPASSWORD="$(cat /keys/admin/postgres_password)"
    RUNTIME_PASSWORD="$(cat /keys/server/runtime_password)"
    ENGINE_PASSWORD="$(cat /keys/server/engine_password)"
    MIGRATOR_PASSWORD="$(cat /keys/migrate/migrator_password)"
    export PGPASSWORD RUNTIME_PASSWORD ENGINE_PASSWORD MIGRATOR_PASSWORD
    exec sh /provision/provision.sh ;;
  portable-kit)
    cd /installation
    begin_kit /managed
    tar -cf /tmp/kit.tar secrets state .env env publisher.pem state.json branding
    file="/export/recovery-$(date -u +%Y%m%dT%H%M%S).age"
    test ! -e "$file"
    age -p -o "$file.pending" /tmp/kit.tar
    mv "$file.pending" "$file"
    end_kit
    echo "Copy backups/${file##*/} off this server. Store the passphrase separately." ;;
  kit)
    cd /keys
    begin_kit managed
    sha256sum --quiet -c /database/.envoyos
    tar -cf /tmp/keys.tar admin migrate server backup managed providers
    age -p -a /tmp/keys.tar
    end_kit ;;
  backup) shift; exec sh /maintenance/backup.sh "$@" ;;
  *) echo "Use keys, provision, kit, restore-kit, rotate or backup." >&2; exit 2 ;;
esac
