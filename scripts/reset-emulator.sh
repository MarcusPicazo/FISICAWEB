#!/usr/bin/env bash
# Vacía Firestore del emulador y vuelve a sembrar los artículos (solo para pruebas locales).
set -e
curl -s -X DELETE "http://127.0.0.1:8080/emulator/v1/projects/demo-biblioteca/databases/(default)/documents" >/dev/null
FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 FIREBASE_STORAGE_EMULATOR_HOST=127.0.0.1:9199 GCLOUD_PROJECT=demo-biblioteca \
  FIREBASE_STORAGE_BUCKET=demo-biblioteca.appspot.com npx tsx scripts/seed-articles.ts "${1:-research}" 2>/dev/null
