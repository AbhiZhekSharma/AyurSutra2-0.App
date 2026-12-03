#!/bin/sh
# Use libpq settings and a private, encrypted destination mounted by the operator.
set -eu
umask 077

destination=${1:?Provide an existing private backup directory}
: "${PGDATABASE:?Set PGDATABASE for the intended database}"
[ -d "$destination" ] || { echo 'Backup directory does not exist' >&2; exit 1; }
stamp=$(date -u +%Y%m%dT%H%M%SZ)
work=$(mktemp -d "$destination/.ayursutra-backup.XXXXXX")
trap 'rm -f -- "$work/archive" "$work/encrypted"; rmdir -- "$work"' EXIT
trap 'exit 1' HUP INT TERM

export PGCONNECT_TIMEOUT=${PGCONNECT_TIMEOUT:-10}
pg_dump --no-password --format=custom --lock-wait-timeout=15s --file "$work/archive"
pg_restore --list "$work/archive" >/dev/null
archive="$destination/ayursutra-$stamp.dump"
payload="$work/archive"
if [ -n "${BACKUP_RECIPIENT_CERT:-}" ]; then
  openssl cms -encrypt -binary -aes-256-gcm -outform DER \
    -in "$work/archive" -out "$work/encrypted" "$BACKUP_RECIPIENT_CERT"
  payload="$work/encrypted"
  archive="$archive.cms"
fi
ln -- "$payload" "$archive"
printf 'Backup verified and published as %s\n' "${archive##*/}"
