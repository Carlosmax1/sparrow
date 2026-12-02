# ffmpeg

Executável standalone usado pelo Sparrow para converter, combinar e verificar
áudio e vídeo. Apenas `ffmpeg` e `ffprobe` são necessários; `ffplay` não é
utilizado.

## Estrutura

Os binários de cada sistema ficam em subpastas separadas e podem coexistir:

```text
bin/ffmpeg/
├── linux/
│   ├── LICENSE.txt
│   └── bin/
│       ├── ffmpeg
│       └── ffprobe
├── windows/
│   ├── LICENSE.txt
│   └── bin/
│       ├── ffmpeg.exe
│       └── ffprobe.exe
└── README.md
```

Para macOS, crie a pasta `darwin/bin/` seguindo o mesmo padrão:

```text
bin/ffmpeg/darwin/bin/ffmpeg
bin/ffmpeg/darwin/bin/ffprobe
```

O Sparrow escolhe automaticamente a subpasta conforme o sistema operacional.
Não é necessário remover os binários da outra plataforma.

## Permissão no Linux/macOS

```bash
chmod +x bin/ffmpeg/linux/bin/ffmpeg
chmod +x bin/ffmpeg/linux/bin/ffprobe
```

## Verificação

```bash
bin/ffmpeg/linux/bin/ffmpeg -version
bin/ffmpeg/linux/bin/ffprobe -version
```

## Licenças

Mantenha o `LICENSE.txt` de cada plataforma junto dos binários correspondentes.

## Origem dos builds

- Windows: https://www.gyan.dev/ffmpeg/builds/ ou
  https://github.com/BtbN/FFmpeg-Builds/releases
- Linux: https://github.com/BtbN/FFmpeg-Builds/releases

> Os executáveis não são versionados. Mantenha este README e os arquivos de
> licença no repositório.
