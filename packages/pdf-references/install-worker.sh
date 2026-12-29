#!/bin/sh
# Installs what's needed to build Zotero's document-worker, using its own lockfile.
set -eu

worker=vendor/document-worker
if [ ! -f "$worker/structured-document-text/package.json" ] || [ ! -f "$worker/pdf.js/package.json" ]; then
    echo "document-worker isn't checked out. Run: git submodule update --init --recursive" >&2
    exit 1
fi
npm ci --prefix "$worker" --no-audit --no-fund
