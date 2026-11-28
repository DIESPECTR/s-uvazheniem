#!/bin/sh
# Build the image and run it in a local Docker container: ./container.sh start|stop|restart|logs
set -eu
name=s-uvazheniem
image=s-uvazheniem:local
cd "$(dirname "$0")"

case "${1:-}" in
  start)
    echo "Building image..."
    docker build -f Dockerfile -t "$image" .
    docker rm -f "$name" >/dev/null 2>&1 || true
    docker run -d --name "$name" --init -p 127.0.0.1:3000:3000 "$image"
    echo "Running: http://localhost:3000  (logs: $0 logs)" ;;
  stop) docker stop "$name" ;;
  restart) exec "$0" start ;;
  logs) docker logs -f "$name" ;;
  *) echo "usage: $0 start|stop|restart|logs" >&2; exit 2 ;;
esac
