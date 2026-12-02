#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

export PATH="$(go env GOPATH)/bin:$PATH"

command -v wails3 >/dev/null 2>&1 || {
  echo "wails3 não encontrado no PATH. Rode: export PATH=\"$(go env GOPATH)/bin:\$PATH\"" >&2
  exit 1
}
command -v tar >/dev/null 2>&1 || {
  echo "tar não encontrado." >&2
  exit 1
}
command -v python3 >/dev/null 2>&1 || {
  echo "python3 não encontrado (necessário para criar o ZIP do Windows)." >&2
  exit 1
}

MAKENSIS="${MAKENSIS:-$(command -v makensis || true)}"

echo "==> Build Linux"
wails3 build

echo "==> Build Windows (cross-compile, CGO desabilitado)"
CGO_ENABLED=0 wails3 build GOOS=windows

echo "==> Verificando ferramentas externas"
TOOLS_DIR="${TOOLS_DIR:-$ROOT/bin}"
export BIN_DIR="$TOOLS_DIR"
"$ROOT/scripts/fetch-tools.sh"

echo "==> Preparando pacotes"
rm -rf "$ROOT/release"
mkdir -p \
  "$ROOT/release/sparrow-linux-amd64/yt-dlp/linux" \
  "$ROOT/release/sparrow-linux-amd64/ffmpeg/linux/bin" \
  "$ROOT/release/sparrow-windows-amd64/yt-dlp/windows" \
  "$ROOT/release/sparrow-windows-amd64/ffmpeg/windows/bin"

# Linux payload
cp "$ROOT/bin/sparrow" "$ROOT/release/sparrow-linux-amd64/"
cp "$ROOT/README.md" "$ROOT/LICENSE" "$ROOT/build/appicon.png" "$ROOT/release/sparrow-linux-amd64/"
mv "$ROOT/release/sparrow-linux-amd64/appicon.png" "$ROOT/release/sparrow-linux-amd64/sparrow.png"
cp "$ROOT/installer/linux/install.sh" "$ROOT/installer/linux/uninstall.sh" "$ROOT/release/sparrow-linux-amd64/"
cp "$TOOLS_DIR/yt-dlp/linux/yt-dlp" "$ROOT/release/sparrow-linux-amd64/yt-dlp/linux/"
cp "$TOOLS_DIR/ffmpeg/linux/bin/ffmpeg" "$TOOLS_DIR/ffmpeg/linux/bin/ffprobe" "$ROOT/release/sparrow-linux-amd64/ffmpeg/linux/bin/"
cp "$TOOLS_DIR/ffmpeg/linux/LICENSE.txt" "$ROOT/release/sparrow-linux-amd64/ffmpeg/linux/"
chmod +x \
  "$ROOT/release/sparrow-linux-amd64/sparrow" \
  "$ROOT/release/sparrow-linux-amd64/install.sh" \
  "$ROOT/release/sparrow-linux-amd64/uninstall.sh" \
  "$ROOT/release/sparrow-linux-amd64/yt-dlp/linux/yt-dlp" \
  "$ROOT/release/sparrow-linux-amd64/ffmpeg/linux/bin/ffmpeg" \
  "$ROOT/release/sparrow-linux-amd64/ffmpeg/linux/bin/ffprobe"

# Windows payload (portable)
cp "$ROOT/bin/sparrow.exe" "$ROOT/release/sparrow-windows-amd64/"
cp "$ROOT/README.md" "$ROOT/LICENSE" "$ROOT/release/sparrow-windows-amd64/"
cp "$TOOLS_DIR/yt-dlp/windows/yt-dlp.exe" "$ROOT/release/sparrow-windows-amd64/yt-dlp/windows/"
cp "$TOOLS_DIR/ffmpeg/windows/bin/ffmpeg.exe" "$TOOLS_DIR/ffmpeg/windows/bin/ffprobe.exe" "$ROOT/release/sparrow-windows-amd64/ffmpeg/windows/bin/"
cp "$TOOLS_DIR/ffmpeg/windows/LICENSE.txt" "$ROOT/release/sparrow-windows-amd64/ffmpeg/windows/"

echo "==> Criando arquivos portáteis"
tar -czf "$ROOT/release/sparrow-linux-amd64.tar.gz" -C "$ROOT/release" sparrow-linux-amd64

python3 - "$ROOT/release/sparrow-windows-amd64" "$ROOT/release/sparrow-windows-amd64.zip" <<'PY'
import sys
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED

root = Path(sys.argv[1])
out = Path(sys.argv[2])
with ZipFile(out, "w", ZIP_DEFLATED, compresslevel=9) as zf:
    for path in sorted(root.rglob("*")):
        if path.is_file():
            zf.write(path, path.relative_to(root.parent))
PY

echo "==> Criando instalador Linux (.run)"
PAYLOAD_TGZ="$(mktemp)"
trap 'rm -f "$PAYLOAD_TGZ"' EXIT
tar -czf "$PAYLOAD_TGZ" -C "$ROOT/release" sparrow-linux-amd64

LINUX_SETUP="$ROOT/release/sparrow-linux-amd64-setup.run"
cat > "$LINUX_SETUP" <<'HEADER'
#!/usr/bin/env bash
set -euo pipefail

MARKER="__SPARROW_PAYLOAD_BELOW__"
PAYLOAD_LINE="$(awk -v marker="$MARKER" '$0 == marker { print NR + 1; exit }' "$0")"
if [[ -z "$PAYLOAD_LINE" ]]; then
  echo "Payload do instalador não encontrado." >&2
  exit 1
fi

TMP_DIR="$(mktemp -d)"
trap 'rm -rf "$TMP_DIR"' EXIT
tail -n +"$PAYLOAD_LINE" "$0" | tar -xz -C "$TMP_DIR"
"$TMP_DIR/sparrow-linux-amd64/install.sh" "$@"
exit 0
HEADER
printf '\n__SPARROW_PAYLOAD_BELOW__\n' >> "$LINUX_SETUP"
cat "$PAYLOAD_TGZ" >> "$LINUX_SETUP"
chmod +x "$LINUX_SETUP"

echo "==> Criando instalador Windows (NSIS)"
if [[ -n "$MAKENSIS" && -x "$MAKENSIS" ]]; then
  if [[ ! -f "$ROOT/build/windows/nsis/MicrosoftEdgeWebview2Setup.exe" ]]; then
    wails3 generate webview2bootstrapper -dir "$ROOT/build/windows/nsis"
  fi

  (
    cd "$ROOT/build/windows/nsis"
    "$MAKENSIS" \
      -DARG_WAILS_AMD64_BINARY="$ROOT/bin/sparrow.exe" \
      -DWAILS_INSTALL_SCOPE=user \
      -DREQUEST_EXECUTION_LEVEL=user \
      project.nsi
  )

  cp "$ROOT/bin/sparrow-amd64-installer.exe" "$ROOT/release/sparrow-windows-amd64-setup.exe"
else
  echo "AVISO: makensis não encontrado. O instalador Windows não foi gerado." >&2
  echo "No Windows, use: wails3 package INSTALL_SCOPE=user" >&2
fi

echo "==> Gerando checksums"
(
  cd "$ROOT/release"
  files=(sparrow-linux-amd64.tar.gz sparrow-windows-amd64.zip)
  [[ -f sparrow-linux-amd64-setup.run ]] && files+=(sparrow-linux-amd64-setup.run)
  [[ -f sparrow-windows-amd64-setup.exe ]] && files+=(sparrow-windows-amd64-setup.exe)
  sha256sum "${files[@]}" > SHA256SUMS
  cat SHA256SUMS
)

echo
echo "Artefatos gerados em: $ROOT/release"
ls -lh "$ROOT/release"
