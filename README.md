# Sparrow

Aplicativo desktop para baixar e converter vídeos e áudios usando **yt-dlp** e
**FFmpeg**.

> Repositório: [github.com/Carlosmax1/sparrow](https://github.com/Carlosmax1/sparrow)

[![GitHub](https://img.shields.io/badge/GitHub-Carlosmax1%2Fsparrow-181717?logo=github)](https://github.com/Carlosmax1/sparrow)
![Version](https://img.shields.io/badge/version-0.0.1-blue)
![Pipeline](https://img.shields.io/badge/pipeline-webhook-2ea44f)
[![Release](https://img.shields.io/github/v/release/Carlosmax1/sparrow?display_name=tag&sort=semver)](https://github.com/Carlosmax1/sparrow/releases)
![Wails](https://img.shields.io/badge/Wails-v3.0.0-DF0000)
![Go](https://img.shields.io/badge/Go-1.26+-00ADD8?logo=go&logoColor=white)
![React](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss&logoColor=white)
![SQLite](https://img.shields.io/badge/SQLite-3-003B57?logo=sqlite&logoColor=white)
[![License: MIT](https://img.shields.io/badge/license-MIT-green)](LICENSE)

> **Versão atual:** `0.0.1`.
>
> A primeira release (`0.0.1`) é publicada manualmente. A partir da próxima
> versão, o build e a publicação são feitos pela pipeline externa acionada por
> webhook.
>
> O fluxo principal de análise, download, conversão, fila, retomada, histórico
> e notificações está implementado. A validação de runtime foi feita
> principalmente em Linux; o código também inclui caminhos e encerramento de
> processos para Windows e macOS.

## Sumário

- [Sobre o projeto](#sobre-o-projeto)
- [Funcionalidades](#funcionalidades)
- [Formatos suportados](#formatos-suportados)
- [Como funciona](#como-funciona)
- [Tecnologias](#tecnologias)
- [Estrutura do projeto](#estrutura-do-projeto)
- [Requisitos](#requisitos)
- [Instalação](#instalação)
- [Binários standalone](#binários-standalone)
- [Desenvolvimento](#desenvolvimento)
- [Build e empacotamento](#build-e-empacotamento)
- [Instaladores](#instaladores)
- [Pipeline externa (webhook)](#pipeline-externa-webhook)
- [Distribuição portátil](#distribuição-portátil)
- [Banco de dados](#banco-de-dados)
- [Utilização](#utilização)
- [Fila e retomada](#fila-e-retomada)
- [Notificações](#notificações)
- [Tratamento de erros](#tratamento-de-erros)
- [Testes](#testes)
- [Solução de problemas](#solução-de-problemas)
- [Limitações](#limitações)
- [Contribuição](#contribuição)
- [Licença](#licença)
- [Agradecimentos](#agradecimentos)
- [Aviso legal](#aviso-legal)

## Sobre o projeto

O **Sparrow** é um gerenciador desktop de downloads de mídia. Ele analisa uma
URL, permite escolher o formato e a qualidade desejados e acompanha todo o
processamento em uma fila, incluindo a conversão feita pelo FFmpeg.

O aplicativo foi construído com **Wails 3** (Go + WebView) e **React**. Toda a
execução acontece localmente: o banco de dados é SQLite, os arquivos são salvos
na pasta escolhida pelo usuário e os downloads são feitos pelo `yt-dlp`.

## Funcionalidades

- Análise real de vídeos e playlists do YouTube com `yt-dlp`.
- Seleção dos vídeos de uma playlist antes de enviar para a fila.
- Download de vídeo com merge e conversão via `ffmpeg`.
- Extração de áudio com conversão para MP3, M4A, FLAC, WAV, OPUS ou OGG.
- Fila com concorrência configurável de 1 a 3 downloads.
- Pausar, retomar, remover, limpar concluídos e tentar novamente.
- Progresso em tempo real.
- Estado “Convertendo...” durante o pós-processamento.
- Histórico persistido no SQLite.
- Notificações nativas e toasts internos ao concluir ou falhar.
- Abertura automática da pasta de destino, se habilitada.
- Escolha de pasta de destino.
- Erros amigáveis com persistência da mensagem no histórico.
- Nenhuma telemetria e nenhum servidor próprio de mídia.

## Formatos suportados

### Atalhos frequentes

A interface destaca os formatos mais usados:

- **MP4** — vídeo + áudio
- **MP3** — áudio universal
- **M4A** — áudio otimizado
- **FLAC** — áudio sem perdas

### Todos os formatos

| Tipo             | Formatos       | Observação                      |
| ---------------- | -------------- | ------------------------------- |
| Vídeo            | MP4, MKV, WEBM | Merge e/ou conversão com FFmpeg |
| Áudio            | MP3, M4A       | Bitrate selecionável            |
| Áudio            | OPUS, OGG      | Qualidade/bitrate selecionável  |
| Áudio sem perdas | FLAC, WAV      | Sem seletor de bitrate          |

### Qualidades

- **Vídeo:** melhor disponível, 2160p, 1440p, 1080p, 720p, 480p e 360p.
- **Áudio com perdas:** 320, 256, 192 ou 128 kbps, conforme o formato.
- **FLAC/WAV:** conversão sem perdas.
- **OGG:** Vorbis em alta, média ou baixa qualidade.

### Exemplo: baixar somente o áudio em FLAC

1. Cole a URL do vídeo.
2. Clique em **Analisar vídeo**.
3. Selecione **FLAC** nos formatos comuns.
4. Clique em **Baixar FLAC**.

O `yt-dlp` baixa a melhor faixa de áudio disponível e o FFmpeg converte o
arquivo para `.flac`.

## Como funciona

1. O frontend envia a URL para o backend.
2. O backend executa `yt-dlp -J` para obter metadados.
3. Ao baixar, o backend monta os argumentos do `yt-dlp` com base no formato e
   na qualidade escolhidos.
4. O `yt-dlp` baixa o arquivo e chama o FFmpeg para remuxar, mesclar ou
   converter a mídia.
5. O stdout é lido em tempo real para atualizar percentual e velocidade.
6. O progresso é persistido no SQLite e emitido ao frontend pelo evento
   `download:updated`.
7. Ao final, o caminho do arquivo é salvo, uma notificação é disparada e a
   próxima tarefa da fila pode iniciar.

### Estados da fila

```text
queued → downloading → processing → completed
                  ↘ paused      ↘ error
```

- `queued`: aguardando uma vaga na concorrência.
- `downloading`: baixando dados.
- `processing`: FFmpeg convertendo ou finalizando o arquivo.
- `paused`: interrompido pelo usuário ou por fechamento do app.
- `completed`: download e conversão concluídos.
- `error`: falha com mensagem persistida e opção de retry.

### Pausa

Pausar encerra o processo atual e preserva o arquivo parcial (`.part`). Ao
retomar, o `yt-dlp` continua o download a partir do ponto em que parou. Se a
pausa acontecer durante a conversão, o arquivo baixado é reutilizado e o
pós-processamento é executado novamente.

## Tecnologias

| Tecnologia                                                         | Uso                                           |
| ------------------------------------------------------------------ | --------------------------------------------- |
| [Wails 3](https://v3.wails.io/)                                    | Framework desktop, serviços Go e notificações |
| [Go 1.26+](https://go.dev/)                                        | Backend, fila, banco e execução de processos  |
| [React 18](https://react.dev/)                                     | Interface                                     |
| [React Router 7](https://reactrouter.com/)                          | Rotas das abas e navegação                    |
| [Motion](https://motion.dev/)                                       | Animações da fila e transições de tela        |
| [TypeScript 5](https://www.typescriptlang.org/)                    | Tipagem do frontend                           |
| [Vite 8](https://vite.dev/)                                        | Build e dev server do frontend                |
| [Tailwind CSS 4](https://tailwindcss.com/)                         | Estilos                                       |
| [Base UI](https://base-ui.com/) + [shadcn](https://ui.shadcn.com/) | Componentes de UI                             |
| [Lucide](https://lucide.dev/)                                      | Ícones                                        |
| [SQLite](https://sqlite.org/)                                      | Banco local com `modernc.org/sqlite`          |
| [yt-dlp](https://github.com/yt-dlp/yt-dlp)                         | Download e análise de mídia                   |
| [FFmpeg](https://ffmpeg.org/)                                      | Conversão, merge e verificação                |

## Estrutura do projeto

```text
sparrow/
├── main.go                    # inicialização do Wails e registro de serviços
├── internal/
│   ├── database/              # SQLite, schema e operações de fila
│   ├── paths/                 # caminhos do app, banco e binários
│   └── service/
│       ├── service.go         # API exposta ao frontend
│       ├── analyze.go         # análise de URL com yt-dlp
│       ├── formats.go         # formatos, qualidades e argumentos
│       ├── queue.go           # fila, concorrência, pausa e retry
│       ├── runner.go          # execução e parsing do progresso
│       ├── errors.go          # validação e mensagens amigáveis
│       ├── notifier.go        # notificações nativas
│       ├── open.go            # abertura da pasta de destino
│       └── process_*.go       # encerramento de processos por plataforma
├── frontend/
│   ├── src/
│   │   ├── app.tsx
│   │   ├── routes.tsx         # rotas: /, /queue, /history e /settings
│   │   ├── app/
│   │   │   ├── layout/root.tsx
│   │   │   ├── providers/     # estado compartilhado e ações
│   │   │   ├── components/    # fila, playlist, histórico e ações
│   │   │   └── pages/
│   │   │       ├── home/
│   │   │       ├── queue/
│   │   │       ├── history/
│   │   │       └── settings/
│   │   ├── components/ui/
│   │   ├── lib/
│   │   └── index.css
│   ├── bindings/              # gerado pelo Wails
│   └── dist/                  # build do frontend
├── build/                     # configurações de empacotamento por plataforma
├── bin/                       # executáveis gerados e ferramentas externas
├── installer/
│   └── linux/                 # instalador e desinstalador do Linux
├── scripts/
│   ├── build-installers.sh    # build dos instaladores Linux/Windows
│   ├── fetch-tools.sh         # baixa yt-dlp/FFmpeg para a pipeline
│   ├── pipeline-ci.sh         # testes e builds de PR/master
│   ├── pipeline-release.sh    # valida a tag, gera instaladores e publica
│   ├── publish-release.py     # cria/atualiza a GitHub Release e envia assets
│   └── set-version.sh         # sincroniza a versão em todos os metadados
├── Taskfile.yml
├── go.mod
├── go.sum
├── LICENSE
└── README.md
```

> O receptor do webhook é uma aplicação separada, fora deste repositório, em
> `../sparrow-webhook` (Docker). O repositório do app contém apenas os scripts
> de build/release executados por ele.

A interface usa os componentes existentes em `frontend/src/components/ui`,
evitando a criação de componentes visuais paralelos.

As abas usam rotas com hash (`#/`, `#/queue`, `#/history` e `#/settings`). Isso
mantém a navegação e o recarregamento funcionando no WebView do Wails sem exigir
fallback de SPA no asset server.

O item **Fila de downloads** exibe um contador com os itens não concluídos.
Quando a fila está vazia, o contador não é exibido.

## Requisitos

### Base

- **Go 1.26+**
- **Wails 3 CLI** (`wails3`) na versão `v3.0.0`
- **Node.js 22+** e **npm**
- `~/go/bin` no `PATH`
- **yt-dlp**, **ffmpeg** e **ffprobe** standalone

### Linux

- Compilador C e ferramentas de build (`gcc`, `pkg-config`).
- Dependências nativas do Wails 3 para Linux (GTK4 e WebKitGTK 6.0).
- O comando `wails3 doctor` indica o que está faltando na sua distribuição.

### Windows

- WebView2 Runtime (presente na maioria das instalações atuais do Windows).
- O build Windows não exige CGO por padrão.

### macOS

- Xcode Command Line Tools:
  ```bash
  xcode-select --install
  ```
- O build macOS usa CGO e requer as ferramentas nativas da Apple.

## Instalação

### 1. Instale o Wails 3

```bash
go install -v github.com/wailsapp/wails/v3/cmd/wails3@v3.0.0
export PATH="$(go env GOPATH)/bin:$PATH"
```

Confira a instalação e as dependências do sistema:

```bash
wails3 version
wails3 doctor
```

Opcionalmente, o assistente do Wails pode ajudar a configurar o ambiente:

```bash
wails3 setup
```

### 2. Clone o repositório

```bash
git clone https://github.com/Carlosmax1/sparrow.git
cd sparrow
```

### 3. Instale as dependências do frontend

```bash
cd frontend
npm install
cd ..
```

### 4. Gere os bindings Go → TypeScript

```bash
wails3 generate bindings -clean=true -ts -i
```

### 5. Verifique os binários externos

Siga a seção [Binários standalone](#binários-standalone) antes de iniciar o
aplicativo.

## Binários standalone

O Sparrow não embute `yt-dlp` nem FFmpeg no executável principal. Eles devem
ficar organizados por sistema operacional ao lado do executável do app:

```text
bin/
├── yt-dlp/
│   ├── linux/
│   │   └── yt-dlp
│   └── windows/
│       └── yt-dlp.exe
└── ffmpeg/
    ├── linux/
    │   ├── LICENSE.txt
    │   └── bin/
    │       ├── ffmpeg
    │       └── ffprobe
    └── windows/
        ├── LICENSE.txt
        └── bin/
            ├── ffmpeg.exe
            └── ffprobe.exe
```

Para macOS, use o mesmo padrão:

```text
bin/yt-dlp/darwin/yt-dlp
bin/ffmpeg/darwin/bin/ffmpeg
bin/ffmpeg/darwin/bin/ffprobe
```

No Linux/macOS, aplique permissão de execução:

```bash
chmod +x bin/yt-dlp/linux/yt-dlp \
  bin/ffmpeg/linux/bin/ffmpeg \
  bin/ffmpeg/linux/bin/ffprobe
```

Verifique as ferramentas:

```bash
bin/yt-dlp/linux/yt-dlp --version
bin/ffmpeg/linux/bin/ffmpeg -version
bin/ffmpeg/linux/bin/ffprobe -version
```

O Sparrow escolhe automaticamente a pasta conforme o sistema operacional em
execução. Apenas `ffmpeg` e `ffprobe` são usados; `ffplay`, documentação e man
pages do FFmpeg não são necessários.

> Os executáveis grandes não são versionados. Mantenha os READMEs e arquivos
> `LICENSE.txt` no repositório.

## Desenvolvimento

Com as dependências e os binários configurados:

```bash
export PATH="$(go env GOPATH)/bin:$PATH"
wails3 dev
```

O comando inicia o backend Go, o Vite e a janela do aplicativo. Alterações no
frontend são recarregadas automaticamente.

Para regenerar os bindings após alterar métodos do serviço Go:

```bash
wails3 generate bindings -clean=true -ts -i
```

Para validar somente o frontend:

```bash
cd frontend
npm run build
```

> Abrir apenas o Vite no navegador não habilita downloads. O frontend mostrará
> “Backend offline” porque as chamadas Wails não estarão disponíveis.

## Build e empacotamento

### Build de produção

```bash
wails3 build
```

Saídas esperadas:

| Plataforma | Saída                                                |
| ---------- | ---------------------------------------------------- |
| Linux      | `bin/sparrow`                                        |
| Windows    | `bin/sparrow.exe`                                    |
| macOS      | `bin/sparrow` e, no empacotamento, `bin/sparrow.app` |

O build do Wails compila o frontend, gera os bindings, aplica os assets e
embute o resultado no executável.

### Pacotes de instalação

```bash
wails3 package
```

O Taskfile do projeto oferece empacotamento por plataforma:

- **Linux:** AppImage, DEB, RPM e AUR.
- **Windows:** instalador NSIS por padrão; o Taskfile também suporta MSIX.
- **macOS:** bundle `.app`; o Taskfile possui tarefas para `.dmg` e build
  universal.

Consulte `wails3 doctor` e a
[documentação de build do Wails 3](https://v3.wails.io/guides/build/)
para dependências específicas de empacotamento.

### Cross-compilação

O projeto inclui tarefas de build com Docker para plataformas diferentes do
host. Prepare a imagem de cross-compilação quando necessário:

```bash
wails3 task setup:docker
```

Consulte os Taskfiles em `build/` para os parâmetros de arquitetura e formato.

## Instaladores

Além dos pacotes portáteis, o projeto pode gerar instaladores para Windows e
Linux:

```text
release/
├── sparrow-windows-amd64-setup.exe
└── sparrow-linux-amd64-setup.run
```

### Windows

Execute o `.exe` e siga o assistente. A instalação do Sparrow é por usuário:

```text
%LOCALAPPDATA%\Programs\Sparrow
```

O instalador inclui:

- `sparrow.exe`
- `yt-dlp.exe`
- `ffmpeg.exe` e `ffprobe.exe`
- `LICENSE` e `README.md`
- WebView2 bootstrapper, executado automaticamente se o runtime estiver ausente

A instalação do app não exige administrador. O instalador oficial do WebView2
pode solicitar elevação se o runtime ainda não estiver presente.

São criados atalhos na área de trabalho e no menu Iniciar. O desinstalador fica
em:

```text
%LOCALAPPDATA%\Programs\Sparrow\uninstall.exe
```

> O instalador não é assinado digitalmente; o Windows pode exibir aviso do
> SmartScreen. A instalação do WebView2 pode exigir internet se o runtime ainda
> não estiver presente.

### Linux

O instalador Linux é um único arquivo autoextraível. Execute como usuário
normal; ele usará `sudo` apenas para instalar dependências ausentes:

```bash
chmod +x sparrow-linux-amd64-setup.run
./sparrow-linux-amd64-setup.run
```

Ele instala por usuário em:

```text
~/.local/opt/sparrow
```

E cria:

- symlink em `~/.local/bin/sparrow`;
- entrada em `~/.local/share/applications/sparrow.desktop`;
- ícone em `~/.local/share/icons/hicolor/256x256/apps/sparrow.png`;
- atalho na área de trabalho do usuário;
- desinstalador em `~/.local/opt/sparrow/uninstall.sh`.

Se faltarem bibliotecas do sistema, o instalador tenta instalar
automaticamente via `apt`, `dnf`, `pacman` ou `zypper`:

- GTK4;
- WebKitGTK 6.0;
- `xdg-utils` e `xdg-user-dirs`.

Essa etapa pode solicitar `sudo` e acesso à internet. Se as bibliotecas e o
`xdg-utils` já estiverem instalados, nenhuma senha é solicitada.

Para desinstalar:

```bash
~/.local/opt/sparrow/uninstall.sh
```

Para remover também configurações, banco de dados e cache:

```bash
~/.local/opt/sparrow/uninstall.sh --purge
```

Os arquivos baixados em `~/Downloads/Sparrow` não são apagados pelo
desinstalador.

### Gerar os instaladores

Em Linux, com `wails3`, `python3` e NSIS (`makensis`) disponíveis:

```bash
./scripts/build-installers.sh
```

O script gera os builds Linux/Windows, monta os pacotes portáteis, cria o `.run`
do Linux, compila o instalador NSIS do Windows e atualiza o `SHA256SUMS`.

Se o `makensis` estiver em um caminho alternativo:

```bash
MAKENSIS=/caminho/para/makensis ./scripts/build-installers.sh
```

No Windows, o instalador NSIS também pode ser gerado com:

```powershell
wails3 package INSTALL_SCOPE=user
```

> As ferramentas `yt-dlp`, `ffmpeg` e `ffprobe` são incluídas nos instaladores.
> As dependências de sistema do Linux são instaladas pelo gerenciador de pacotes
> da distribuição.

## Pipeline externa (webhook)

A `master` é a branch estável. O CI/CD é feito por um receptor próprio, em
Docker, que recebe os webhooks do GitHub e executa os scripts deste repositório.

```text
feature branch → pull request → webhook → pipeline-ci
merge na master → webhook → pipeline-ci
tag v* → webhook → pipeline-release → GitHub Release
```

O receptor fica em uma pasta separada do projeto principal:

```text
/home/cmaximo/app/sparrow/
├── sparrow/           # este repositório (app + scripts)
└── sparrow-webhook/   # receptor Docker, fora do repositório do app
```

O `sparrow-webhook` valida a assinatura HMAC, enfileira um job por vez, faz
checkout limpo do commit/tag e executa:

| Evento | Condição | Script | Resultado |
| --- | --- | --- | --- |
| `pull_request` | aberto/sincronizado/reaberto, base `master` | `scripts/pipeline-ci.sh` | testes + builds Linux/Windows |
| `push` | `refs/heads/master` | `scripts/pipeline-ci.sh` | testes + builds Linux/Windows |
| `push` | tag `v*` | `scripts/pipeline-release.sh` | instaladores + GitHub Release |
| `ping` | qualquer | — | valida a entrega |

Pull requests de forks são ignorados por padrão (`PIPELINE_ALLOW_FORKS=false`),
porque o runner tem acesso ao token do GitHub. O status publicado no commit é
`sparrow/pipeline`.

### Subindo o receptor

O receptor e o Dockerfile estão em `../sparrow-webhook`:

```bash
cd /home/cmaximo/app/sparrow/sparrow-webhook
cp .env.example .env
# edite .env: PIPELINE_WEBHOOK_SECRET e GH_TOKEN
docker compose up -d --build
docker compose logs -f
```

O container inclui Go 1.26, Node.js 22, Wails 3.0.0, GTK4/WebKitGTK 6.0,
NSIS, Python 3, git, curl e xz-utils. O primeiro job clona o repositório em um
volume próprio; o cache de Go, npm e ferramentas fica em outro volume.

O serviço escuta em `127.0.0.1:8081`. Publique-o por HTTPS com um proxy reverso
(Caddy, nginx ou equivalente). O guia completo está em
`../sparrow-webhook/README.md`.

### Configurações no GitHub

1. **Settings → General → Default branch**
   - Defina `master` como branch padrão.

2. **Settings → Webhooks → Add webhook**
   - **Payload URL:** `https://seu-host/webhook/github`
   - **Content type:** `application/json`
   - **Secret:** o mesmo valor de `PIPELINE_WEBHOOK_SECRET`
   - **SSL verification:** habilitado
   - **Events:** `Pushes`, `Pull requests` e `Ping`
   - O evento `Ping` deve retornar HTTP 200.

3. **Settings → Branches → Branch protection rules**
   - Crie uma regra para `master`.
   - Ative **Require a pull request before merging**.
   - Ative **Require status checks to pass before merging** e selecione
     `sparrow/pipeline`.
   - Opcionalmente, exija a branch atualizada antes do merge.

### Token do GitHub

O `GH_TOKEN` usado pelo receptor precisa de:

- **Contents: Read and write** — clonar e publicar releases.
- **Commit statuses: Read and write** — publicar o status `sparrow/pipeline`.
- **Metadata: Read** — automático.

Para um classic PAT, o escopo `repo` cobre os dois. O token fica somente no
`.env` do receptor (ou no gerenciador de secrets do servidor), nunca no
repositório.

### Release 0.0.1 (manual)

A primeira release é manual e deve ser publicada **antes** de ativar o webhook
no GitHub. Assim o push da tag `v0.0.1` não dispara a pipeline.

A versão do aplicativo deve estar como `0.0.1` em `build/config.yml`. A tag
precisa corresponder exatamente a essa versão (`v0.0.1`).

Depois de revisar e enviar a `master`:

```bash
git switch master
git add .
git commit -m "chore(release): v0.0.1"
git pull --rebase origin master
git push origin master

git tag -a v0.0.1 -m "Sparrow v0.0.1"
git push origin v0.0.1
```

Gere os instaladores e publique a release manualmente:

```bash
go test ./internal/...
./scripts/build-installers.sh

GH_TOKEN='github_pat_...' \
GITHUB_REPOSITORY='Carlosmax1/sparrow' \
PIPELINE_TAG='v0.0.1' \
python3 scripts/publish-release.py
```

O script cria a release `Sparrow v0.0.1` e envia:

- `sparrow-linux-amd64-setup.run`
- `sparrow-windows-amd64-setup.exe`
- `sparrow-linux-amd64.tar.gz`
- `sparrow-windows-amd64.zip`
- `SHA256SUMS`

Se preferir a interface do GitHub, em **Releases → Draft a new release**
escolha a tag `v0.0.1`, use o título `Sparrow v0.0.1` e anexe os cinco arquivos
de `release/`.

Depois de publicar a `0.0.1`, configure o webhook no GitHub e suba o receptor
para as próximas versões.

### Próximas releases (webhook)

Atualize a versão em todos os metadados, faça commit, crie a tag e envie:

```bash
./scripts/set-version.sh 0.0.2
git add .
git commit -m "chore(release): v0.0.2"
git pull --rebase origin master
git push origin master

git tag -a v0.0.2 -m "Sparrow v0.0.2"
git push origin v0.0.2
```

O push da tag dispara o webhook, que:

1. faz checkout da tag;
2. valida `v0.0.2` contra `build/config.yml` e os metadados;
3. roda os testes;
4. baixa `yt-dlp` e FFmpeg;
5. gera os instaladores;
6. cria ou atualiza a GitHub Release e envia os assets.

### Scripts da pipeline

| Script | Uso |
| --- | --- |
| `scripts/pipeline-ci.sh` | testes Go e builds Linux/Windows |
| `scripts/pipeline-release.sh` | validação da tag, testes, instaladores e publicação |
| `scripts/publish-release.py` | cria/atualiza a release e envia assets via API |
| `scripts/set-version.sh` | sincroniza a versão em build, frontend e README |
| `scripts/build-installers.sh` | gera os pacotes e instaladores |
| `scripts/fetch-tools.sh` | baixa yt-dlp/FFmpeg para os pacotes |

Para testar sem executar build/release, use `PIPELINE_DRY_RUN=true`. O webhook
também aceita esse modo para validar a entrega sem rodar a pipeline.

### Solução de problemas da pipeline

- **Webhook retorna 401:** segredo diferente entre GitHub e
  `PIPELINE_WEBHOOK_SECRET`, ou proxy alterando o corpo.
- **Webhook retorna 503:** fila cheia; aguarde ou aumente
  `PIPELINE_QUEUE_SIZE`.
- **Status não aparece no PR:** confira `GH_TOKEN` e a permissão
  **Commit statuses: Read and write**.
- **Release falha na validação da versão:** rode
  `./scripts/set-version.sh <versão>` e faça commit antes de criar a tag.
- **Instalador Windows não gerado:** confira `makensis` no host/container.

## Distribuição portátil

Para distribuir uma versão portátil sem usar os instaladores da seção anterior,
mantenha a seguinte estrutura junto do executável:

### Linux

```text
Sparrow/
├── sparrow
├── yt-dlp/
│   └── linux/
│       └── yt-dlp
└── ffmpeg/
    └── linux/
        ├── LICENSE.txt
        └── bin/
            ├── ffmpeg
            └── ffprobe
```

### Windows

```text
Sparrow/
├── sparrow.exe
├── yt-dlp/
│   └── windows/
│       └── yt-dlp.exe
└── ffmpeg/
    └── windows/
        ├── LICENSE.txt
        └── bin/
            ├── ffmpeg.exe
            └── ffprobe.exe
```

O backend procura os binários no diretório do executável. Se o app for
instalado em outro local, coloque as pastas `yt-dlp` e `ffmpeg` ao lado do
binário, ou ajuste o empacotamento para copiá-las.

> No macOS, o executável fica dentro do bundle `.app`
> (`sparrow.app/Contents/MacOS`). Se estiver usando o bundle, as ferramentas
> precisam estar no mesmo diretório do executável dentro do bundle ou o app
> deve ser distribuído como binário acompanhado das pastas.

## Banco de dados

O SQLite é criado automaticamente na primeira execução:

| Sistema | Caminho                                            |
| ------- | -------------------------------------------------- |
| Windows | `%APPDATA%\sparrow\sparrow.db`                     |
| Linux   | `~/.config/sparrow/sparrow.db`                     |
| macOS   | `~/Library/Application Support/sparrow/sparrow.db` |

Tabelas:

- `downloads`: fila, progresso e histórico.
- `settings`: preferências do aplicativo.

Campos principais de `downloads`:

```text
id, url, title, channel, thumbnail, duration_seconds,
format, quality, status, progress, speed, file_path,
error, created_at, updated_at, completed_at
```

O banco usa WAL e é acessado pelo driver Go puro `modernc.org/sqlite`, sem CGO.

Para redefinir o aplicativo, feche-o e apague o arquivo `sparrow.db` do caminho
correspondente ao seu sistema. As preferências e o histórico serão recriados na
próxima execução.

## Utilização

1. Cole a URL de um vídeo.
2. Clique em **Analisar vídeo**.
3. Confira título, canal, duração e thumbnail.
4. Escolha um dos formatos comuns ou abra **Todos os formatos**.
5. Escolha a qualidade/bitrate, quando aplicável.
6. Clique em **Baixar**.
7. Acompanhe o progresso na fila.

### Ações da fila

- **Pausar/retomar:** interrompe e continua o download.
- **Tentar novamente:** disponível para itens com erro.
- **Abrir pasta:** disponível para itens concluídos.
- **Remover:** cancela o download e remove o registro.
- **Limpar concluídos:** remove apenas registros concluídos.

Remover ou limpar itens do histórico **não apaga os arquivos baixados**.

### Preferências

- Pasta de destino.
- Quantidade de downloads simultâneos (1 a 3).
- Notificações ao concluir ou falhar.
- Abertura automática da pasta de destino.

## Fila e retomada

A fila é processada em ordem de criação, respeitando o limite de concorrência.
Quando uma vaga é liberada, o próximo item `queued` inicia automaticamente.

- Ao fechar o aplicativo, downloads ativos são cancelados e marcados como
  pausados.
- Na próxima execução, itens pausados continuam pausados; itens enfileirados
  são processados.
- Arquivos parciais `.part` podem permanecer após pausa ou remoção; eles são
  reutilizados em uma retomada.
- Processos filhos do `yt-dlp` (incluindo FFmpeg) são encerrados em grupo no
  Linux/macOS e com `taskkill /T` no Windows.

## Notificações

O Sparrow envia notificações nativas e toasts internos:

- **Sucesso:** título “Download concluído” com o nome da mídia e o formato.
- **Falha:** título “Falha no download” com a mensagem resumida.

As notificações nativas podem ser desativadas nas preferências. O toast interno
continua sendo usado como feedback visual da fila.

Observações:

- Linux depende de um serviço de notificações via D-Bus.
- macOS solicita autorização ao usuário; builds não assinados podem não exibir
  notificações nativas.
- Windows usa as notificações do sistema via Wails.
- Se o serviço nativo não estiver disponível, o aplicativo continua funcionando.

## Tratamento de erros

Antes de iniciar um download, o backend valida:

- URL HTTP/HTTPS.
- Formato e qualidade.
- Existência e permissão de `yt-dlp`, `ffmpeg` e `ffprobe`.
- Criação da pasta de destino.

Durante a execução:

- As últimas linhas do stderr do `yt-dlp` são capturadas.
- Mensagens comuns são traduzidas (vídeo privado, login, formato indisponível,
  falta de espaço, permissão, timeout etc.).
- O erro é salvo em `downloads.error`.
- A interface mostra o erro com a opção **Tentar novamente**.
- O processo inteiro é encerrado ao pausar, remover ou fechar o aplicativo.

Comandos são executados diretamente, sem shell, para evitar injeção de comandos.

## Testes

```bash
go test ./internal/...
cd frontend && npm run build && cd ..
wails3 build
```

Os testes automatizados cobrem caminhos, banco, formatos, argumentos do
`yt-dlp`, parsing de progresso e mensagens de erro. Eles não dependem de rede.

Validações manuais realizadas durante o desenvolvimento:

- Áudio do YouTube convertido para **FLAC** e verificado com `ffprobe`
  (`codec_name=flac`).
- Vídeo convertido/remuxado para **MP4**.
- Conversões de áudio para **OGG**, **OPUS** e **M4A**.
- Pausa e retomada com preservação do download parcial.
- Fila com concorrência, conclusão e retry.

## Solução de problemas

### “Backend offline”

O app foi aberto apenas pelo Vite no navegador. Use `wails3 dev` ou o executável
gerado pelo Wails para que os serviços Go estejam disponíveis.

### “yt-dlp não encontrado” / “ffmpeg não encontrado”

Confira a estrutura de `bin/` e se os caminhos correspondem ao sistema
operacional. No Linux/macOS, aplique `chmod +x`.

### Permissão de execução no Linux/macOS

```bash
chmod +x bin/yt-dlp/linux/yt-dlp \
  bin/ffmpeg/linux/bin/ffmpeg \
  bin/ffmpeg/linux/bin/ffprobe
```

### O YouTube pede login ou verificação

O Sparrow ainda não possui interface de cookies. Alguns vídeos exigem
autenticação ou verificação anti-bot. Atualize o `yt-dlp` e tente novamente mais
tarde.

### Aviso de runtime JavaScript

Versões recentes do `yt-dlp` podem avisar que não há runtime JavaScript
disponível. Instalar Deno ou Node pode habilitar mais formatos do YouTube. O
download continua funcionando, mas alguns formatos podem ficar ausentes.

### Notificações não aparecem

- Linux: verifique o serviço de notificações/D-Bus da sua sessão.
- macOS: permita notificações nas configurações do sistema.
- Windows: verifique as notificações do aplicativo no sistema.
- O toast interno ainda deve aparecer mesmo quando a notificação nativa falhar.

### Erros de compilação no Linux

Execute:

```bash
wails3 doctor
```

Instale as dependências indicadas (compilador C, GTK4/WebKitGTK 6.0 e
`pkg-config`) e tente novamente.

### Erros de compilação no Windows

Verifique se o WebView2 Runtime está instalado e se o Go está no `PATH`.
O build Windows usa `CGO_ENABLED=0` por padrão.

### Erros de compilação no macOS

Instale as Command Line Tools com `xcode-select --install`. Notificações nativas
exigem um bundle assinado.

### Banco corrompido ou configurações antigas

Feche o app, faça backup e remova `sparrow.db` do caminho indicado na seção
[Banco de dados](#banco-de-dados). O arquivo será recriado.

## Limitações

- Playlists são expandidas em downloads individuais na fila; não há um job
  único para a playlist inteira.
- A detecção automática de playlist cobre links do YouTube; outros sites entram como vídeo único.
- Não há interface para cookies, login ou contas.
- Legendas e faixas múltiplas de áudio não são configuráveis.
- Não há atualização automática do aplicativo nem das ferramentas externas.
- O app não contorna DRM; baixa apenas conteúdo acessível pelo `yt-dlp`.
- O template de nome dos arquivos é fixo (`Título [ID].ext`).
- O FFmpeg/ffprobe precisam estar disponíveis para merge e conversão.
- O suporte a Windows/macOS está implementado no código, mas a validação de
  runtime principal foi feita em Linux.

## Contribuição

Contribuições são bem-vindas.

1. Abra uma issue descrevendo o problema ou a melhoria.
2. Crie uma branch a partir da `main`.
3. Faça as alterações mantendo o estilo do projeto.
4. Rode os testes e builds:

   ```bash
   gofmt -w main.go internal
   go test ./internal/...
   cd frontend && npm run build
   wails3 build
   ```

5. Abra um pull request explicando a mudança.

Evite commitar os binários de `yt-dlp`/FFmpeg e o diretório `frontend/dist`; eles
são gerados ou baixados localmente.

## Licença

Distribuído sob a licença **MIT**. Consulte o arquivo [LICENSE](LICENSE).

© 2026 Carlos Máximo.

Os binários de terceiros mantêm suas próprias licenças:

- `yt-dlp`: consulte o repositório oficial.
- FFmpeg: consulte `bin/ffmpeg/<plataforma>/LICENSE.txt`.

## Agradecimentos

- [Wails](https://wails.io/) pelo framework desktop.
- [yt-dlp](https://github.com/yt-dlp/yt-dlp) pela análise e download.
- [FFmpeg](https://ffmpeg.org/) pela conversão e merge.
- [React](https://react.dev/), [Vite](https://vite.dev/) e
  [Tailwind CSS](https://tailwindcss.com/).
- [Base UI](https://base-ui.com/), [shadcn](https://ui.shadcn.com/) e
  [Lucide](https://lucide.dev/) pelos componentes e ícones.

## Aviso legal

O Sparrow é apenas uma interface local para ferramentas de download e conversão.
O projeto não hospeda, distribui ou transmite mídia.

Baixe somente conteúdos que você tem permissão para usar. Respeite direitos
autorais, licenças e os termos de serviço dos sites utilizados. Não use o
aplicativo para contornar DRM, restrições de acesso ou medidas de proteção.
