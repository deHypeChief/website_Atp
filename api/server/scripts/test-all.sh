#!/usr/bin/env sh
# Runs each test file in its own process (each uses its own database on TEST_MONGO_URL).
set -e
export USER_JWT="${USER_JWT:-u}" ADMIN_JWT="${ADMIN_JWT:-a}"
for f in tests/*.test.ts; do
  echo "== $f"
  bun test "$f"
done
