#!/bin/sh
# Run the app in a local Podman container: ./container.sh start|stop|restart|logs
set -eu
name=s-uvazheniem
cd "$(dirname "$0")"

case "${1:-}" in
  start)
    if podman container exists "$name"; then
      podman start "$name"
    else
      # label=disable: Fedora SELinux blocks reads from a $HOME bind mount; this avoids relabeling repo files.
      podman run -d --name "$name" --init -p 127.0.0.1:3000:3000 \
        --security-opt label=disable \
        -v "$PWD":/app:ro -v /app/node_modules -v /app/dist -w /app \
        docker.io/library/node:22-slim sh -c "npm ci && npm run build && npm start"
    fi
    echo "Building, ready in ~1 min: http://localhost:3000  (progress: $0 logs)" ;;
  stop) podman stop "$name" ;;
  restart) podman restart "$name" ;;
  logs) podman logs -f "$name" ;;
  *) echo "usage: $0 start|stop|restart|logs" >&2; exit 2 ;;
esac
