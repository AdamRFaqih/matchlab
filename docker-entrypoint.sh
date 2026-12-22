#!/bin/sh
set -e

# Build DATABASE_URL from the POSTGRES_* parts when it isn't given explicitly. The password
# (and user/db) are URL-encoded so special characters like @ : / # % don't break the URL.
if [ -z "$DATABASE_URL" ] && [ -n "$POSTGRES_PASSWORD" ]; then
  DATABASE_URL=$(node -e '
    const e = encodeURIComponent;
    const env = process.env;
    const user = env.POSTGRES_USER || "matchlab";
    const db = env.POSTGRES_DB || "matchlab_prod";
    const host = env.POSTGRES_HOST || "db";
    const port = env.POSTGRES_PORT || "5432";
    process.stdout.write(`postgresql://${e(user)}:${e(env.POSTGRES_PASSWORD)}@${host}:${port}/${e(db)}?schema=public`);
  ')
  export DATABASE_URL
fi

if [ -n "$DATABASE_URL" ] && [ -d "prisma/migrations" ]; then
  echo "Applying database migrations..."

  PRISMA_BIN="${PRISMA_BIN:-./node_modules/.bin/prisma}"
  if [ ! -x "$PRISMA_BIN" ]; then
    echo "Error: Prisma CLI not found at $PRISMA_BIN; cannot apply migrations." >&2
    exit 1
  fi

  MAX_RETRIES=5
  RETRY_COUNT=0
  MIGRATION_SUCCESS=false

  until [ "$RETRY_COUNT" -ge "$MAX_RETRIES" ]; do
    if "$PRISMA_BIN" migrate deploy; then
      MIGRATION_SUCCESS=true
      echo "Database migrations applied successfully."
      break
    fi

    RETRY_COUNT=$((RETRY_COUNT + 1))
    if [ "$RETRY_COUNT" -lt "$MAX_RETRIES" ]; then
      echo "Database migration attempt $RETRY_COUNT failed, retrying in 2 seconds..."
      sleep 2
    fi
  done

  if [ "$MIGRATION_SUCCESS" != "true" ]; then
    # Fail loudly: serving traffic against a partial/out-of-date schema only produces
    # runtime 500s. A non-zero exit lets `restart: unless-stopped` retry and shows the error.
    echo "Error: database migration failed after $MAX_RETRIES attempts. Refusing to start the app." >&2
    exit 1
  fi
fi

exec "$@"
