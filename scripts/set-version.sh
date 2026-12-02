#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

if [[ $# -ne 1 ]]; then
  echo "Uso: $0 <versão> (ex.: 0.0.2)" >&2
  exit 1
fi

VERSION="$1"
if [[ ! "$VERSION" =~ ^[0-9]+\.[0-9]+\.[0-9]+([-.][0-9A-Za-z.-]+)?$ ]]; then
  echo "Versão inválida: $VERSION" >&2
  exit 1
fi

python3 - "$VERSION" <<'PY'
import json
import re
import sys
from pathlib import Path

version = sys.argv[1]
root = Path.cwd()


def read(path: str) -> str:
    file = root / path
    if not file.is_file():
        raise SystemExit(f"arquivo não encontrado: {path}")
    return file.read_text(encoding="utf-8")


def write(path: str, text: str) -> None:
    (root / path).write_text(text, encoding="utf-8")


def replace(path: str, old: str, new: str, required: bool = True) -> None:
    text = read(path)
    if old not in text:
        if required:
            raise SystemExit(f"{path}: trecho não encontrado: {old!r}")
        return
    write(path, text.replace(old, new))


config = read("build/config.yml")
match = re.search(r'(?m)^  version: "([^"]+)"', config)
if not match:
    raise SystemExit("não foi possível ler a versão em build/config.yml")
old = match.group(1)

if old == version:
    print(f"Versão já é {version}; nada a alterar.")
    raise SystemExit(0)

replace("build/config.yml", f'  version: "{old}"', f'  version: "{version}"')

replace(
    "build/windows/nsis/wails_tools.nsh",
    f'!define INFO_PRODUCTVERSION "{old}"',
    f'!define INFO_PRODUCTVERSION "{version}"',
)
replace(
    "build/windows/nsis/project.nsi",
    f'# Default "{old}"',
    f'# Default "{version}"',
    required=False,
)
replace(
    "build/windows/info.json",
    f'"file_version": "{old}"',
    f'"file_version": "{version}"',
)
replace(
    "build/windows/info.json",
    f'"ProductVersion": "{old}"',
    f'"ProductVersion": "{version}"',
)
replace(
    "build/windows/wails.exe.manifest",
    f'version="{old}"',
    f'version="{version}"',
)

msix_match = re.match(r"^(\d+)\.(\d+)\.(\d+)", version)
if not msix_match:
    raise SystemExit("versão inválida para MSIX")
msix_version = f"{msix_match.group(1)}.{msix_match.group(2)}.{msix_match.group(3)}.0"
for path in ("build/windows/msix/template.xml", "build/windows/msix/app_manifest.xml"):
    text = read(path)
    updated = re.sub(
        r'(?m)^(\s*)Version="\d+\.\d+\.\d+\.\d+"',
        rf'\1Version="{msix_version}"',
        text,
    )
    if updated == text and f'Version="{msix_version}"' not in text:
        raise SystemExit(f"{path}: Version não encontrada")
    write(path, updated)

for path in (
    "build/darwin/Info.plist",
    "build/darwin/Info.dev.plist",
    "build/ios/Info.plist",
    "build/ios/Info.dev.plist",
):
    replace(path, old, version)

android = read("build/android/app/build.gradle")
android = re.sub(r'versionName\s+"[^"]+"', f'versionName "{version}"', android)
android, count = re.subn(
    r"versionCode\s+(\d+)",
    lambda match: f"versionCode {int(match.group(1)) + 1}",
    android,
    count=1,
)
if count != 1:
    raise SystemExit("build/android/app/build.gradle: versionCode não encontrado")
write("build/android/app/build.gradle", android)

replace(
    "build/linux/nfpm/nfpm.yaml",
    f'version: "{old}"',
    f'version: "{version}"',
)

package_json = root / "frontend/package.json"
package = json.loads(package_json.read_text(encoding="utf-8"))
package["version"] = version
package_json.write_text(
    json.dumps(package, indent=2, ensure_ascii=False) + "\n",
    encoding="utf-8",
)

package_lock = root / "frontend/package-lock.json"
lock = json.loads(package_lock.read_text(encoding="utf-8"))
lock["version"] = version
if "packages" in lock and "" in lock["packages"]:
    lock["packages"][""]["version"] = version
package_lock.write_text(
    json.dumps(lock, indent=2, ensure_ascii=False) + "\n",
    encoding="utf-8",
)

readme = read("README.md")
readme = readme.replace(f"version-{old}-blue", f"version-{version}-blue")
readme = readme.replace(f"**Versão atual:** `{old}`", f"**Versão atual:** `{version}`")
write("README.md", readme)

print(f"Versão atualizada: {old} -> {version}")
PY
