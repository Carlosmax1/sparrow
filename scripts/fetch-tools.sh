#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
BIN_DIR="${BIN_DIR:-$ROOT/bin}"
YTDLP_VERSION="${YTDLP_VERSION:-2026.11.23}"
YTDLP_LINUX_ASSET="${YTDLP_LINUX_ASSET:-yt-dlp_linux}"
YTDLP_LINUX_URL="${YTDLP_LINUX_URL:-}"
YTDLP_WINDOWS_URL="${YTDLP_WINDOWS_URL:-}"
FFMPEG_LINUX_URL="${FFMPEG_LINUX_URL:-https://github.com/BtbN/FFmpeg-Builds/releases/latest/download/ffmpeg-master-latest-linux64-gpl.tar.xz}"
FFMPEG_WINDOWS_URL="${FFMPEG_WINDOWS_URL:-https://github.com/BtbN/FFmpeg-Builds/releases/latest/download/ffmpeg-master-latest-win64-gpl.zip}"

if [[ -z "$YTDLP_LINUX_URL" || -z "$YTDLP_WINDOWS_URL" ]]; then
  if [[ "$YTDLP_VERSION" == "latest" ]]; then
    YTDLP_BASE="https://github.com/yt-dlp/yt-dlp/releases/latest/download"
  else
    YTDLP_BASE="https://github.com/yt-dlp/yt-dlp/releases/download/$YTDLP_VERSION"
  fi
  YTDLP_LINUX_URL="${YTDLP_LINUX_URL:-$YTDLP_BASE/$YTDLP_LINUX_ASSET}"
  YTDLP_WINDOWS_URL="${YTDLP_WINDOWS_URL:-$YTDLP_BASE/yt-dlp.exe}"
fi

for command in curl tar python3; do
  if ! command -v "$command" >/dev/null 2>&1; then
    echo "$command não encontrado." >&2
    exit 1
  fi
done

mkdir -p \
  "$BIN_DIR/yt-dlp/linux" \
  "$BIN_DIR/yt-dlp/windows" \
  "$BIN_DIR/ffmpeg/linux/bin" \
  "$BIN_DIR/ffmpeg/windows/bin"

TMP_DIR="$(mktemp -d)"
trap 'rm -rf "$TMP_DIR"' EXIT

download() {
  local url="$1"
  local output="$2"
  echo "Baixando: $url"
  curl -fL --retry 3 --retry-delay 2 --connect-timeout 30 --max-time 600 -o "$output" "$url"
}

if [[ ! -x "$BIN_DIR/yt-dlp/linux/yt-dlp" ]]; then
  download "$YTDLP_LINUX_URL" "$BIN_DIR/yt-dlp/linux/yt-dlp"
  chmod +x "$BIN_DIR/yt-dlp/linux/yt-dlp"
fi

if [[ ! -f "$BIN_DIR/yt-dlp/windows/yt-dlp.exe" ]]; then
  download "$YTDLP_WINDOWS_URL" "$BIN_DIR/yt-dlp/windows/yt-dlp.exe"
fi

if [[ ! -x "$BIN_DIR/ffmpeg/linux/bin/ffmpeg" || ! -x "$BIN_DIR/ffmpeg/linux/bin/ffprobe" ]]; then
  download "$FFMPEG_LINUX_URL" "$TMP_DIR/ffmpeg-linux.tar.xz"
  mkdir -p "$TMP_DIR/linux"
  tar -xJf "$TMP_DIR/ffmpeg-linux.tar.xz" -C "$TMP_DIR/linux"
  ffmpeg_bin="$(find "$TMP_DIR/linux" -type f -path '*/bin/ffmpeg' | head -n1)"
  ffprobe_bin="$(find "$TMP_DIR/linux" -type f -path '*/bin/ffprobe' | head -n1)"
  license_file="$(find "$TMP_DIR/linux" -maxdepth 2 -type f -name 'LICENSE.txt' | head -n1)"
  if [[ -z "$ffmpeg_bin" || -z "$ffprobe_bin" ]]; then
    echo "FFmpeg Linux: executáveis não encontrados no pacote." >&2
    exit 1
  fi
  cp "$ffmpeg_bin" "$BIN_DIR/ffmpeg/linux/bin/ffmpeg"
  cp "$ffprobe_bin" "$BIN_DIR/ffmpeg/linux/bin/ffprobe"
  if [[ -n "$license_file" ]]; then
    cp "$license_file" "$BIN_DIR/ffmpeg/linux/LICENSE.txt"
  fi
  chmod +x "$BIN_DIR/ffmpeg/linux/bin/ffmpeg" "$BIN_DIR/ffmpeg/linux/bin/ffprobe"
fi

if [[ ! -f "$BIN_DIR/ffmpeg/windows/bin/ffmpeg.exe" || ! -f "$BIN_DIR/ffmpeg/windows/bin/ffprobe.exe" ]]; then
  download "$FFMPEG_WINDOWS_URL" "$TMP_DIR/ffmpeg-windows.zip"
  mkdir -p "$TMP_DIR/windows"
  python3 - "$TMP_DIR/ffmpeg-windows.zip" "$TMP_DIR/windows" <<'PY'
import sys
from zipfile import ZipFile

archive, destination = sys.argv[1], sys.argv[2]
with ZipFile(archive) as zf:
    zf.extractall(destination)
PY
  ffmpeg_bin="$(find "$TMP_DIR/windows" -type f -path '*/bin/ffmpeg.exe' | head -n1)"
  ffprobe_bin="$(find "$TMP_DIR/windows" -type f -path '*/bin/ffprobe.exe' | head -n1)"
  license_file="$(find "$TMP_DIR/windows" -maxdepth 2 -type f -name 'LICENSE.txt' | head -n1)"
  if [[ -z "$ffmpeg_bin" || -z "$ffprobe_bin" ]]; then
    echo "FFmpeg Windows: executáveis não encontrados no pacote." >&2
    exit 1
  fi
  cp "$ffmpeg_bin" "$BIN_DIR/ffmpeg/windows/bin/ffmpeg.exe"
  cp "$ffprobe_bin" "$BIN_DIR/ffmpeg/windows/bin/ffprobe.exe"
  if [[ -n "$license_file" ]]; then
    cp "$license_file" "$BIN_DIR/ffmpeg/windows/LICENSE.txt"
  fi
fi

echo
echo "Ferramentas em $BIN_DIR:"
"$BIN_DIR/yt-dlp/linux/yt-dlp" --version | sed 's/^/  yt-dlp: /'
"$BIN_DIR/ffmpeg/linux/bin/ffmpeg" -version 2>/dev/null | head -n1 | sed 's/^/  /'
"$BIN_DIR/ffmpeg/linux/bin/ffprobe" -version 2>/dev/null | head -n1 | sed 's/^/  /'
