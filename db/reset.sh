#!/usr/bin/env bash
set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
cd "$REPO_ROOT"

CONTAINER="driving_school_db"
DB_USER="admin"
DB_NAME="driving_school"

PSQL_CMD=(docker exec -i "$CONTAINER" psql -U "$DB_USER" -d "$DB_NAME" -v ON_ERROR_STOP=1)

echo "Dropping and recreating public schema..."
"${PSQL_CMD[@]}" -c "DROP SCHEMA IF EXISTS public CASCADE; CREATE SCHEMA public;"

for sql_file in \
  db/init/00_extensions.sql \
  db/schema.sql \
  db/functions.sql \
  db/views.sql
do
  echo "Running ${sql_file}..."
  "${PSQL_CMD[@]}" < "$sql_file"
done

if [ -s "db/seed.py" ]; then
  echo "Running db/seed.py..."
  python3 db/seed.py
else
  echo "Skipping db/seed.py (file is empty)."
fi

echo "Database reset complete."

