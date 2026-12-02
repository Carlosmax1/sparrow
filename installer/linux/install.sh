#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
APP_NAME="Sparrow"
APP_DIR="${XDG_OPT_HOME:-$HOME/.local/opt}/sparrow"
BIN_DIR="${XDG_BIN_HOME:-$HOME/.local/bin}"
DATA_HOME="${XDG_DATA_HOME:-$HOME/.local/share}"
APPLICATIONS_DIR="$DATA_HOME/applications"
ICONS_DIR="$DATA_HOME/icons/hicolor/256x256/apps"
DESKTOP_DIR="$(xdg-user-dir DESKTOP 2>/dev/null || true)"
SKIP_DEPS=0

if [[ -z "${DESKTOP_DIR:-}" ]]; then
  DESKTOP_DIR="$HOME/Desktop"
fi

usage() {
  cat <<'EOF'
Uso: install.sh [--no-deps]

  --no-deps   Não tenta instalar dependências do sistema.
  --help      Mostra esta ajuda.
EOF
}

for arg in "$@"; do
  case "$arg" in
    --no-deps) SKIP_DEPS=1 ;;
    --help|-h) usage; exit 0 ;;
    *) echo "Opção desconhecida: $arg" >&2; usage >&2; exit 2 ;;
  esac
done

if [[ "$EUID" -eq 0 ]]; then
  echo "Execute este instalador como usuário normal; ele pedirá sudo apenas para dependências." >&2
  exit 1
fi

if [[ "$(uname -m)" != "x86_64" ]]; then
  echo "Este instalador é para Linux x86_64. Arquitetura detectada: $(uname -m)" >&2
  exit 1
fi

for required in \
  sparrow \
  sparrow.png \
  LICENSE \
  README.md \
  uninstall.sh \
  yt-dlp/linux/yt-dlp \
  ffmpeg/linux/bin/ffmpeg \
  ffmpeg/linux/bin/ffprobe; do
  if [[ ! -e "$SCRIPT_DIR/$required" ]]; then
    echo "Pacote incompleto: arquivo ausente em $SCRIPT_DIR/$required" >&2
    exit 1
  fi
done

if pgrep -x sparrow >/dev/null 2>&1; then
  echo "O Sparrow está em execução. Feche o aplicativo antes de instalar." >&2
  exit 1
fi

missing_libs() {
  if command -v ldd >/dev/null 2>&1; then
    ldd "$SCRIPT_DIR/sparrow" 2>/dev/null | awk '/not found/{print $1}' || true
  fi
}

install_deps() {
  echo "Dependências do sistema ausentes:"
  echo "$1"
  echo
  echo "O instalador precisa usar sudo para instalar as bibliotecas GTK/WebKitGTK."

  if ! command -v sudo >/dev/null 2>&1; then
    echo "sudo não encontrado. Instale GTK4, WebKitGTK 6.0 e xdg-utils manualmente." >&2
    exit 1
  fi

  if command -v apt-get >/dev/null 2>&1; then
    sudo apt-get update
    sudo apt-get install -y libgtk-4-1 libwebkitgtk-6.0-4 xdg-utils xdg-user-dirs
  elif command -v dnf >/dev/null 2>&1; then
    sudo dnf install -y gtk4 webkitgtk6.0 xdg-utils xdg-user-dirs
  elif command -v pacman >/dev/null 2>&1; then
    sudo pacman -S --needed --noconfirm gtk4 webkitgtk-6.0 xdg-utils xdg-user-dirs
  elif command -v zypper >/dev/null 2>&1; then
    sudo zypper --non-interactive install libgtk-4-1 libwebkitgtk-6_0-4 xdg-utils xdg-user-dirs
  else
    echo "Gerenciador de pacotes não reconhecido. Instale manualmente GTK4 e WebKitGTK 6.0." >&2
    exit 1
  fi
}

missing="$(missing_libs)"
needs_xdg=0
if ! command -v xdg-open >/dev/null 2>&1; then
  needs_xdg=1
fi

if [[ ( -n "$missing" || "$needs_xdg" -eq 1 ) && "$SKIP_DEPS" -eq 0 ]]; then
  install_deps "${missing:-xdg-open ausente (pacote xdg-utils)}"
  missing="$(missing_libs)"
  needs_xdg=0
  if ! command -v xdg-open >/dev/null 2>&1; then
    needs_xdg=1
  fi
fi

if [[ -n "$missing" ]]; then
  echo "Ainda faltam bibliotecas do sistema:" >&2
  echo "$missing" >&2
  echo "Instale GTK4 e WebKitGTK 6.0 e execute novamente." >&2
  exit 1
fi

if [[ "$needs_xdg" -eq 1 ]]; then
  echo "Aviso: xdg-open não encontrado; o botão de abrir pasta pode não funcionar." >&2
fi

echo "Instalando $APP_NAME em $APP_DIR..."

mkdir -p "$APP_DIR" "$BIN_DIR" "$APPLICATIONS_DIR" "$ICONS_DIR" "$DESKTOP_DIR"
rm -rf "$APP_DIR"
mkdir -p "$APP_DIR"

cp -a "$SCRIPT_DIR/sparrow" "$APP_DIR/"
cp -a "$SCRIPT_DIR/yt-dlp" "$APP_DIR/"
cp -a "$SCRIPT_DIR/ffmpeg" "$APP_DIR/"
cp -a "$SCRIPT_DIR/README.md" "$SCRIPT_DIR/LICENSE" "$SCRIPT_DIR/sparrow.png" "$APP_DIR/"
cp -a "$SCRIPT_DIR/uninstall.sh" "$APP_DIR/uninstall.sh"

chmod +x \
  "$APP_DIR/sparrow" \
  "$APP_DIR/yt-dlp/linux/yt-dlp" \
  "$APP_DIR/ffmpeg/linux/bin/ffmpeg" \
  "$APP_DIR/ffmpeg/linux/bin/ffprobe" \
  "$APP_DIR/uninstall.sh"

ln -sfn "$APP_DIR/sparrow" "$BIN_DIR/sparrow"
cp -f "$SCRIPT_DIR/sparrow.png" "$ICONS_DIR/sparrow.png"

DESKTOP_FILE="$APPLICATIONS_DIR/sparrow.desktop"
cat > "$DESKTOP_FILE" <<EOF
[Desktop Entry]
Version=1.0
Type=Application
Name=Sparrow
Comment=Gerenciador de downloads de vídeos
Exec="$APP_DIR/sparrow" %u
Icon=$ICONS_DIR/sparrow.png
Terminal=false
Categories=AudioVideo;Utility;
StartupWMClass=sparrow
EOF

chmod 644 "$DESKTOP_FILE"
cp -f "$DESKTOP_FILE" "$DESKTOP_DIR/sparrow.desktop"
chmod +x "$DESKTOP_DIR/sparrow.desktop"

if command -v gio >/dev/null 2>&1; then
  gio set "$DESKTOP_DIR/sparrow.desktop" metadata::trusted true 2>/dev/null || true
fi

if command -v update-desktop-database >/dev/null 2>&1; then
  update-desktop-database "$APPLICATIONS_DIR" >/dev/null 2>&1 || true
fi

echo
echo "Instalação concluída."
echo "  Aplicativo: $APP_DIR/sparrow"
echo "  Comando:    $BIN_DIR/sparrow"
echo "  Atalho:     $DESKTOP_DIR/sparrow.desktop"
echo "  Desinstalar: $APP_DIR/uninstall.sh"
echo
if [[ ":$PATH:" != *":$BIN_DIR:"* ]]; then
  echo "Adicione $BIN_DIR ao PATH para executar 'sparrow' pelo terminal."
fi
