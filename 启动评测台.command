#!/bin/zsh
set -eu
cd "$(dirname "$0")"
exec "$PWD/Agent-Studio/启动评测台.command"
