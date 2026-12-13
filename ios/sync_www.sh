#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
WWW_DIR="$SCRIPT_DIR/KIONWarehouse/www"

rm -rf "$WWW_DIR"
mkdir -p "$WWW_DIR/css" "$WWW_DIR/js" "$WWW_DIR/icons"

cp -f "$ROOT_DIR/index.html" "$WWW_DIR/index.html"
cp -f "$ROOT_DIR/css/styles.css" "$WWW_DIR/css/styles.css"
cp -f "$ROOT_DIR/js/"*.js "$WWW_DIR/js/"
if [ -d "$ROOT_DIR/icons" ]; then
  cp -f "$ROOT_DIR/icons/"*.png "$WWW_DIR/icons/"
fi

echo "Synced offline web assets into $WWW_DIR"
