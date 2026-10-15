#!/bin/sh
set -e
# The uploads folder is usually a folder on the host. Give it to the "node"
# user, then run the server as that user instead of root.
if [ "$(id -u)" = "0" ]; then
  mkdir -p "${UPLOAD_DIR:-/data/uploads}"
  chown -R node:node "${UPLOAD_DIR:-/data/uploads}" /srv/app/Backend/uploads 2>/dev/null || true
  exec setpriv --reuid=node --regid=node --init-groups "$@"
fi
exec "$@"
