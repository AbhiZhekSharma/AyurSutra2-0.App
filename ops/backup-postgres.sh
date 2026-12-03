#!/bin/sh
# Use libpq settings and a private, encrypted destination mounted by the operator.
set -eu
umask 077

destination=${1:?Provide an existing private backup directory}
: "${PGDATABASE:?Set PGDATABASE for the intended database}"
[ -d "$destination" ] || { echo 'Backup directory does not exist' >&2; exit 1; }
stamp=$(date -u +%Y%m%dT%H%M%SZ)
work=$(mktemp -d "$destination/.ayursutra-backup.XXXXXX")
trap 'rm -f -- "$work/archive"; rmdir -- "$work"' EXIT
trap 'exit 1' HUP INT TERM

export PGCONNECT_TIMEOUT=${PGCONNECT_TIMEOUT:-10}
pg_dump --no-password --format=custom --lock-wait-timeout=15s --file "$work/archive"
pg_restore --list "$work/archive" >/dev/null
archive="$destination/ayursutra-$stamp.dump"
ln -- "$work/archive" "$archive"
printf 'Backup verified and published as %s\n' "ayursutra-$stamp.dump"
