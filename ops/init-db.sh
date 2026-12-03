#!/bin/sh
set -eu
psql -X -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" <<'SQL'
\getenv owner_password REHEARSAL_OWNER_PASSWORD
\getenv runtime_password REHEARSAL_RUNTIME_PASSWORD
CREATE ROLE ayursutra_owner LOGIN PASSWORD :'owner_password';
CREATE ROLE ayursutra_api LOGIN PASSWORD :'runtime_password';
REVOKE ALL ON DATABASE ayursutra_rehearsal FROM PUBLIC;
ALTER DATABASE ayursutra_rehearsal OWNER TO ayursutra_owner;
GRANT CONNECT ON DATABASE ayursutra_rehearsal TO ayursutra_api;
REVOKE ALL ON SCHEMA public FROM PUBLIC;
CREATE EXTENSION btree_gist;
SQL
