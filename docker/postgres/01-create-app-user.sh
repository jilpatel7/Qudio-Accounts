#!/bin/sh
set -eu

# The bootstrap generates an alphanumeric password, safe to use in this SQL literal.
case "$QUDIO_DATABASE_PASSWORD" in
  ''|*[!a-zA-Z0-9]*)
    echo "QUDIO_DATABASE_PASSWORD must contain only letters and digits." >&2
    exit 1
    ;;
esac

psql --no-psqlrc --set ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" <<SQL
CREATE ROLE qudio_app WITH LOGIN PASSWORD '$QUDIO_DATABASE_PASSWORD'
  NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
ALTER DATABASE qudio_development OWNER TO qudio_app;
ALTER SCHEMA public OWNER TO qudio_app;
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
SQL
