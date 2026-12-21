#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
if ! command -v cargo >/dev/null; then
  echo 'Установите Rust: https://rustup.rs/ и откройте новый терминал.' >&2
  exit 1
fi
pkg-config --exists webkit2gtk-4.1 || {
  echo 'Нужны пакеты сборки. Команда для Ubuntu 24.04:' >&2
  echo 'sudo apt install build-essential curl pkg-config libwebkit2gtk-4.1-dev libayatana-appindicator3-dev librsvg2-dev patchelf file' >&2
  exit 1
}
npm ci
npm test
cargo test --manifest-path src-tauri/Cargo.toml --locked
npm run desktop:build -- -- --locked
printf '\nГотовые пакеты: src-tauri/target/release/bundle/deb/\n'
