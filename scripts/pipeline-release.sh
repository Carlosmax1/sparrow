#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

export PATH="$(go env GOPATH)/bin:$PATH"

TAG="${PIPELINE_TAG:-}"
if [[ -z "$TAG" && "${GITHUB_REF:-}" == refs/tags/* ]]; then
  TAG="${GITHUB_REF#refs/tags/}"
fi
if [[ -z "$TAG" ]]; then
  echo "PIPELINE_TAG não definido (ex.: v0.0.1)." >&2
  exit 1
fi
if [[ ! "$TAG" =~ ^v[0-9]+\.[0-9]+\.[0-9]+([-.][0-9A-Za-z.-]+)?$ ]]; then
  echo "Tag inválida: $TAG (esperado vX.Y.Z)." >&2
  exit 1
fi

VERSION="${TAG#v}"
CONFIG_VERSION="$(sed -n 's/^  version: "\(.*\)".*/\1/p' build/config.yml | head -n 1)"
if [[ -z "$CONFIG_VERSION" ]]; then
  echo "Não foi possível ler a versão de build/config.yml." >&2
  exit 1
fi
if [[ "$VERSION" != "$CONFIG_VERSION" ]]; then
  echo "A tag $TAG não corresponde à versão $CONFIG_VERSION de build/config.yml." >&2
  echo "Rode ./scripts/set-version.sh $VERSION e faça commit antes de criar a tag." >&2
  exit 1
fi

if ! grep -q "INFO_PRODUCTVERSION \"$VERSION\"" build/windows/nsis/wails_tools.nsh; then
  echo "A versão do instalador Windows não é $VERSION." >&2
  echo "Rode ./scripts/set-version.sh $VERSION e faça commit antes de criar a tag." >&2
  exit 1
fi
if ! grep -q "version: \"$VERSION\"" build/linux/nfpm/nfpm.yaml; then
  echo "A versão do pacote Linux não é $VERSION." >&2
  exit 1
fi
if ! grep -q "\"version\": \"$VERSION\"" frontend/package.json; then
  echo "A versão do frontend não é $VERSION." >&2
  exit 1
fi

echo "==> Pipeline Release $TAG"
echo "    versão: $VERSION"

if [[ "${PIPELINE_DRY_RUN:-false}" == "true" ]]; then
  echo "==> Dry run: release validada, build não será executado"
  exit 0
fi

for command in go node npm wails3 python3; do
  if ! command -v "$command" >/dev/null 2>&1; then
    echo "Comando não encontrado: $command" >&2
    exit 1
  fi
done

if [[ -z "${GH_TOKEN:-}" ]]; then
  echo "GH_TOKEN não definido; necessário para publicar a release." >&2
  exit 1
fi

echo "==> Validando tag e commit"
git rev-parse --verify "refs/tags/$TAG^{commit}" >/dev/null
TAG_COMMIT="$(git rev-parse "$TAG^{commit}")"
HEAD_COMMIT="$(git rev-parse HEAD)"
if [[ "$TAG_COMMIT" != "$HEAD_COMMIT" ]]; then
  echo "HEAD ($HEAD_COMMIT) não está no commit da tag $TAG ($TAG_COMMIT)." >&2
  exit 1
fi
if [[ -n "$(git status --porcelain)" ]]; then
  echo "Há alterações não commitadas; faça commit antes de publicar a release." >&2
  git status --short >&2
  exit 1
fi

echo "==> Dependências do frontend"
(
  cd frontend
  npm ci --no-audit --no-fund
)

echo "==> Testes Go"
go test ./internal/...

echo "==> Instaladores"
./scripts/build-installers.sh

echo "==> Publicando release $TAG"
PIPELINE_TAG="$TAG" python3 scripts/publish-release.py
