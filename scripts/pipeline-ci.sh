#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

export PATH="$(go env GOPATH)/bin:$PATH"

echo "==> Pipeline CI"
echo "    commit: ${PIPELINE_COMMIT:-$(git rev-parse HEAD 2>/dev/null || echo desconhecido)}"
echo "    ref:    ${PIPELINE_REF:-desconhecido}"

if [[ "${PIPELINE_DRY_RUN:-false}" == "true" ]]; then
  echo "==> Dry run: CI não será executada"
  exit 0
fi

for command in go node npm wails3; do
  if ! command -v "$command" >/dev/null 2>&1; then
    echo "Comando não encontrado: $command" >&2
    exit 1
  fi
done

echo "==> Dependências do frontend"
(
  cd frontend
  npm ci --no-audit --no-fund
)

echo "==> Testes Go"
go test ./internal/...

echo "==> Build Linux"
wails3 build

echo "==> Build Windows (cross-compile, CGO desabilitado)"
CGO_ENABLED=0 wails3 build GOOS=windows

test -x bin/sparrow
test -f bin/sparrow.exe
echo "==> CI concluída"
