# yt-dlp

Executável standalone usado pelo Sparrow para analisar e baixar vídeos.

## Estrutura

Os binários de cada sistema ficam em subpastas separadas e podem coexistir:

```text
bin/yt-dlp/
├── linux/
│   └── yt-dlp
├── windows/
│   └── yt-dlp.exe
└── README.md
```

Para macOS, crie a pasta `darwin/` seguindo o mesmo padrão:

```text
bin/yt-dlp/darwin/yt-dlp
```

O Sparrow escolhe automaticamente a subpasta conforme o sistema operacional.
Não é necessário remover os binários da outra plataforma.

## Permissão no Linux/macOS

```bash
chmod +x bin/yt-dlp/linux/yt-dlp
```

## Verificação

```bash
bin/yt-dlp/linux/yt-dlp --version
```

## Atualização

Substitua o arquivo da plataforma desejada por uma versão mais recente:

- https://github.com/yt-dlp/yt-dlp/releases

> Os executáveis não são versionados. Mantenha este README no repositório.
