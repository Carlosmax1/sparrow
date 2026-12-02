#!/usr/bin/env python3
"""Publica uma release do Sparrow no GitHub usando apenas a biblioteca padrão."""

from __future__ import annotations

import http.client
import json
import os
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent.parent

API_URL = os.environ.get("GITHUB_API_URL", "https://api.github.com").rstrip("/")
UPLOAD_URL = os.environ.get("GITHUB_UPLOAD_URL", "https://uploads.github.com").rstrip("/")
REPOSITORY = os.environ.get("GITHUB_REPOSITORY", "").strip()
TOKEN = os.environ.get("GH_TOKEN", "").strip()
TAG = (os.environ.get("PIPELINE_TAG") or "").strip()
DRY_RUN = os.environ.get("PIPELINE_DRY_RUN", "false").lower() == "true"

ASSETS = [
    ("release/sparrow-linux-amd64-setup.run", "Instalador Linux (.run)"),
    ("release/sparrow-windows-amd64-setup.exe", "Instalador Windows (.exe)"),
    ("release/sparrow-linux-amd64.tar.gz", "Pacote portátil Linux"),
    ("release/sparrow-windows-amd64.zip", "Pacote portátil Windows"),
    ("release/SHA256SUMS", "Checksums SHA-256"),
]


class GitHubError(RuntimeError):
    def __init__(self, status: int, message: str):
        super().__init__(f"GitHub API {status}: {message}")
        self.status = status


def headers() -> dict[str, str]:
    return {
        "Authorization": f"Bearer {TOKEN}",
        "Accept": "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
        "User-Agent": "sparrow-pipeline",
    }


def api_request(
    method: str,
    path: str,
    payload: dict[str, Any] | None = None,
    expected: tuple[int, ...] = (200, 201),
    retry: bool = True,
) -> Any:
    url = f"{API_URL}{path}"
    data = json.dumps(payload).encode("utf-8") if payload is not None else None
    attempts = 3 if retry else 1
    last_error: Exception | None = None

    for attempt in range(attempts):
        request = urllib.request.Request(url, data=data, method=method, headers=headers())
        if data is not None:
            request.add_header("Content-Type", "application/json")
        try:
            with urllib.request.urlopen(request, timeout=60) as response:
                body = response.read()
                if response.status not in expected:
                    raise GitHubError(response.status, body.decode("utf-8", "replace"))
                return json.loads(body) if body else {}
        except urllib.error.HTTPError as exc:
            body = exc.read().decode("utf-8", "replace")
            if retry and exc.code in (502, 503, 504) and attempt < attempts - 1:
                last_error = GitHubError(exc.code, body)
                time.sleep(2**attempt)
                continue
            raise GitHubError(exc.code, body) from exc
        except urllib.error.URLError as exc:
            if retry and attempt < attempts - 1:
                last_error = exc
                time.sleep(2**attempt)
                continue
            raise

    raise RuntimeError(f"falha na API do GitHub: {last_error}")


def get_release() -> dict[str, Any] | None:
    try:
        return api_request(
            "GET",
            f"/repos/{REPOSITORY}/releases/tags/{urllib.parse.quote(TAG, safe='')}",
        )
    except GitHubError as exc:
        if exc.status == 404:
            return None
        raise


def release_body() -> str:
    notes_path = os.environ.get("PIPELINE_RELEASE_NOTES", "").strip()
    if notes_path:
        path = Path(notes_path)
        if not path.is_absolute():
            path = ROOT / path
        if not path.is_file():
            raise SystemExit(f"Arquivo de notas não encontrado: {path}")
        return path.read_text(encoding="utf-8").strip()

    return f"""## Sparrow {TAG}

Instaladores e pacotes portáteis do Sparrow.

### Instalação

- **Linux:** `sparrow-linux-amd64-setup.run`
- **Windows:** `sparrow-windows-amd64-setup.exe`

Os pacotes portáteis (`sparrow-linux-amd64.tar.gz` e
`sparrow-windows-amd64.zip`) incluem o aplicativo, `yt-dlp`, FFmpeg e ffprobe.

### Verificação

Baixe também o `SHA256SUMS` e confira os arquivos:

```bash
sha256sum -c SHA256SUMS
```
"""


def create_or_update_release() -> dict[str, Any]:
    release = get_release()
    body = release_body()

    if release is None:
        payload = {
            "tag_name": TAG,
            "name": f"Sparrow {TAG}",
            "body": body,
            "draft": False,
            "prerelease": "-" in TAG,
            "generate_release_notes": True,
        }
        release = api_request(
            "POST",
            f"/repos/{REPOSITORY}/releases",
            payload,
            expected=(201,),
            retry=False,
        )
        print(f"Release criada: {release['html_url']}")
        return release

    payload = {
        "name": f"Sparrow {TAG}",
        "body": body,
        "draft": False,
        "prerelease": "-" in TAG,
    }
    release = api_request(
        "PATCH",
        f"/repos/{REPOSITORY}/releases/{release['id']}",
        payload,
        expected=(200,),
    )
    print(f"Release atualizada: {release['html_url']}")
    return release


def list_assets(release_id: int) -> list[dict[str, Any]]:
    assets: list[dict[str, Any]] = []
    page = 1
    while True:
        data = api_request(
            "GET",
            f"/repos/{REPOSITORY}/releases/{release_id}/assets?per_page=100&page={page}",
        )
        if not data:
            break
        assets.extend(data)
        if len(data) < 100:
            break
        page += 1
    return assets


def delete_asset(asset_id: int) -> None:
    api_request(
        "DELETE",
        f"/repos/{REPOSITORY}/releases/assets/{asset_id}",
        expected=(204,),
    )


def upload_asset(release_id: int, path: Path, label: str) -> None:
    parsed = urllib.parse.urlsplit(UPLOAD_URL)
    if parsed.scheme != "https" or not parsed.hostname:
        raise SystemExit(f"GITHUB_UPLOAD_URL inválido: {UPLOAD_URL}")

    query = urllib.parse.urlencode({"name": path.name, "label": label})
    base_path = parsed.path.rstrip("/")
    url_path = f"{base_path}/repos/{REPOSITORY}/releases/{release_id}/assets?{query}"

    connection = http.client.HTTPSConnection(
        parsed.hostname,
        port=parsed.port or 443,
        timeout=600,
    )
    try:
        connection.putrequest("POST", url_path)
        for key, value in headers().items():
            connection.putheader(key, value)
        connection.putheader("Content-Type", "application/octet-stream")
        connection.putheader("Content-Length", str(path.stat().st_size))
        connection.endheaders()

        with path.open("rb") as handle:
            while True:
                chunk = handle.read(1024 * 1024)
                if not chunk:
                    break
                connection.send(chunk)

        response = connection.getresponse()
        body = response.read()
        if response.status not in (200, 201):
            raise GitHubError(response.status, body.decode("utf-8", "replace"))
        print(f"  enviado: {path.name} ({path.stat().st_size} bytes)")
    finally:
        connection.close()


def validate() -> None:
    if not re.fullmatch(r"[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+", REPOSITORY):
        raise SystemExit("GITHUB_REPOSITORY deve estar no formato owner/repo.")
    if not re.fullmatch(r"v[0-9]+\.[0-9]+\.[0-9]+(?:[-.][0-9A-Za-z.-]+)?", TAG):
        raise SystemExit("PIPELINE_TAG deve estar no formato vX.Y.Z.")
    if not DRY_RUN and not TOKEN:
        raise SystemExit("GH_TOKEN não definido.")

    config_path = ROOT / "build/config.yml"
    if not config_path.is_file():
        raise SystemExit("build/config.yml não encontrado.")
    config = config_path.read_text(encoding="utf-8")
    match = re.search(r'(?m)^  version: "([^"]+)"', config)
    if not match:
        raise SystemExit("Não foi possível ler a versão de build/config.yml.")
    if match.group(1) != TAG[1:]:
        raise SystemExit(
            f"A tag {TAG} não corresponde à versão {match.group(1)} de build/config.yml."
        )

    for relative, _ in ASSETS:
        path = ROOT / relative
        if not path.is_file() or path.stat().st_size == 0:
            raise SystemExit(f"Arquivo não encontrado ou vazio: {path}")


def main() -> int:
    validate()

    if DRY_RUN:
        print(f"Dry run: release {TAG} em {REPOSITORY}")
        for relative, label in ASSETS:
            path = ROOT / relative
            print(f"  {relative} ({path.stat().st_size} bytes) - {label}")
        return 0

    release = create_or_update_release()
    release_id = int(release["id"])
    existing = {asset["name"]: asset for asset in list_assets(release_id)}

    for relative, label in ASSETS:
        path = ROOT / relative
        if path.name in existing:
            print(f"  removendo asset antigo: {path.name}")
            delete_asset(int(existing[path.name]["id"]))
        upload_asset(release_id, path, label)

    print(f"Release publicada: {release['html_url']}")
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except GitHubError as exc:
        print(f"Erro: {exc}", file=sys.stderr)
        raise SystemExit(1)
    except (urllib.error.URLError, http.client.HTTPException, OSError) as exc:
        print(f"Erro de rede: {exc}", file=sys.stderr)
        raise SystemExit(1)
