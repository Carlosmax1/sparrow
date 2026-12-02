#!/usr/bin/env bash
set -euo pipefail

SCRIPT_PATH="$(readlink -f -- "${BASH_SOURCE[0]}" 2>/dev/null || printf '%s' "${BASH_SOURCE[0]}")"
APP_DIR="$(cd -- "$(dirname -- "$SCRIPT_PATH")" && pwd)"
BIN_DIR="${XDG_BIN_HOME:-$HOME/.local/bin}"
DATA_HOME="${XDG_DATA_HOME:-$HOME/.local/share}"
APPLICATIONS_DIR="$DATA_HOME/applications"
ICONS_DIR="$DATA_HOME/icons/hicolor/256x256/apps"
DESKTOP_DIR="$(xdg-user-dir DESKTOP 2>/dev/null || true)"
PURGE=0

if [[ -z "${DESKTOP_DIR:-}" ]]; then
  DESKTOP_DIR="$HOME/Desktop"
fi

for arg in "$@"; do
  case "$arg" in
    --purge) PURGE=1 ;;
    --help|-h)
      cat <<'EOF'
Uso: uninstall.sh [--purge]

  --purge   Remove também o banco/configurações em ~/.config/sparrow.
            Os arquivos baixados não são removidos.
EOF
      exit 0
      ;;
    *)
      echo "Opção desconhecida: $arg" >&2
      exit 2
      ;;
  esac
done

if pgrep -x sparrow >/dev/null 2>&1; then
  echo "O Sparrow está em execução. Feche o aplicativo antes de desinstalar." >&2
  exit 1
fi

echo "Removendo o Sparrow..."

if [[ -L "$BIN_DIR/sparrow" ]]; then
  target="$(readlink -f -- "$BIN_DIR/sparrow" 2>/dev/null || true)"
  if [[ "$target" == "$APP_DIR/sparrow" ]]; then
    rm -f "$BIN_DIR/sparrow"
  fi
fi

rm -f "$APPLICATIONS_DIR/sparrow.desktop"
rm -f "$ICONS_DIR/sparrow.png"
rm -f "$DESKTOP_DIR/sparrow.desktop"

if command -v update-desktop-database >/dev/null 2>&1; then
  update-desktop-database "$APPLICATIONS_DIR" >/dev/null 2>&1 || true
fi

if [[ "$PURGE" -eq 1 ]]; then
  rm -rf \
    "${XDG_CONFIG_HOME:-$HOME/.config}/sparrow" \
    "${XDG_CONFIG_HOME:-$HOME/.config}/Sparrow" \
    "${XDG_CACHE_HOME:-$HOME/.cache}/sparrow"
  echo "Configurações, banco de dados e cache removidos."
fi

rm -rf "$APP_DIR"

echo "Sparrow desinstalado."
