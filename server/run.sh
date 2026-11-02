#!/bin/sh
# Builds and restarts the service, and loads the keys it reads if they exist.
# One file so a shell with a damaged history never has to parse a long line.
set -e
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
cd "$SCRIPT_DIR" || exit 1

# Keys are read from .tools/auth.env when present. Nothing secret is ever
# written into this repository; the file is local and remains local.
if [ -f "$ROOT_DIR/.tools/auth.env" ]; then
  set -a
  . "$ROOT_DIR/.tools/auth.env"
  set +a
fi

go vet ./...
go build -o bin/swm-server .

OLD=$(pgrep -f 'bin/swm-server')
[ -n "$OLD" ] && kill $OLD
sleep 0.6

nohup ./bin/swm-server >> server.log 2>&1 &
sleep 1.2

curl -s -m 5 http://127.0.0.1:8090/api/health
echo
curl -s -m 5 http://127.0.0.1:8090/api/auth/config
echo
