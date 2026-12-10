#!/usr/bin/env bash
# Arranca la app en modo desarrollo (Vite + Electron).
# Usa el Node.js instalado localmente en ~/.local/node.
set -e
export PATH="$HOME/.local/node/bin:$PATH"
cd "$(dirname "$0")"
exec npm start
