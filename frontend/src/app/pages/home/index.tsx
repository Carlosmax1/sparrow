import { useRef } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  CheckIcon,
  ClockIcon,
  DownloadIcon,
  FolderIcon,
  LinkIcon,
  LoaderCircleIcon,
  PlayIcon,
  SearchIcon,
} from 'lucide-react';

import { PlaylistPreview } from '@/app/components/playlist-preview';
import { useApp } from '@/app/providers/app-provider';
import { useDownload } from '@/app/providers/download-provider';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { qualityMeta } from '@/lib/download';
import { formatClock, formatDuration, formatViews } from '@/lib/format';
import { cn } from '@/lib/utils';

export function HomePage() {
  const { settings, backendOnline, ready } = useApp();
  const downloadButtonRef = useRef<HTMLDivElement>(null);
  const reduceMotion = useReducedMotion();
  const {
    url,
    setUrl,
    media,
    playlist,
    selectedPlaylistCount,
    analysisError,
    format,
    quality,
    isAnalyzing,
    downloading,
    formats,
    selectedFormat,
    qualityOptions,
    commonFormats,
    videoFormats,
    audioFormats,
    downloadLabel,
    analyze,
    pasteUrl,
    selectFormat,
    setQuality,
    download,
  } = useDownload();

  return (
    <>
      <div className="mb-8">
        <p className="mb-2 text-[11px] font-semibold uppercase tracking-[.13em] text-[#ff523e]">Novo download</p>
        <h1 className="text-[30px] font-semibold tracking-[-.035em] text-[#171a22] sm:text-[36px]">Baixe seu vídeo ou playlist</h1>
        <p className="mt-2 max-w-lg text-[13px] leading-relaxed text-[#7f8390]">Cole a URL do vídeo ou da playlist, escolha o formato e envie os itens para a fila.</p>
      </div>

      <Card className="gap-0 rounded-[18px] border-[#e4e6eb] bg-white px-2 py-2 ring-0 shadow-[0_8px_32px_rgba(31,38,53,.06)]">
        <CardContent className="flex-col gap-2 px-0 py-0 sm:flex-row sm:items-center">
          <div className="flex min-w-0 flex-1 items-center gap-3 px-3">
            <LinkIcon className="size-5 shrink-0 text-[#a2a6b0]" />
            <Input
              value={url}
              onChange={(event) => setUrl(event.target.value)}
              onKeyDown={(event) => event.key === 'Enter' && void analyze()}
              aria-label="URL do vídeo ou playlist"
              placeholder="Cole aqui a URL do vídeo ou playlist do YouTube"
              className="h-12 min-w-0 flex-1 border-0 bg-transparent px-0 text-[13px] text-[#414550] shadow-none outline-none placeholder:text-[#b2b5bd] focus-visible:ring-0"
            />
            <Button
              variant="outline"
              size="sm"
              onClick={() => void pasteUrl()}
              className="h-8 rounded-lg border-[#e6e7eb] bg-white px-3 text-[10px] font-semibold uppercase tracking-wide text-[#727681] shadow-none hover:bg-[#f7f7f9]"
            >
              Colar
            </Button>
          </div>
          <Button
            size="lg"
            onClick={() => void analyze()}
            disabled={!url.trim() || isAnalyzing || !backendOnline}
            className="h-12 rounded-xl px-6 text-xs font-semibold shadow-[0_8px_20px_rgba(255,79,59,.23)]"
          >
            {isAnalyzing ? <LoaderCircleIcon className="size-4 animate-spin" /> : <SearchIcon className="size-4" />}
            {isAnalyzing ? 'Analisando...' : 'Analisar link'}
          </Button>
        </CardContent>
      </Card>

      {ready && !backendOnline && (
        <div className="mt-4 rounded-xl border border-[#f0d9b5] bg-[#fffaf0] px-4 py-3 text-[10px] leading-relaxed text-[#96651f]">
          O backend não está conectado. Abra o Sparrow pelo aplicativo desktop para analisar e baixar vídeos.
        </div>
      )}

      {isAnalyzing && (
        <Card className="mt-7 gap-0 rounded-[20px] border-[#e4e6eb] bg-white p-6 ring-0">
          <div className="flex animate-pulse gap-5">
            <Skeleton className="h-[132px] w-[220px] shrink-0 rounded-xl bg-[#eceef2]" />
            <div className="flex-1 space-y-4 pt-2">
              <Skeleton className="h-3 w-24 rounded-full bg-[#eceef2]" />
              <Skeleton className="h-5 w-3/4 rounded-full bg-[#e7e9ee]" />
              <Skeleton className="h-3 w-1/2 rounded-full bg-[#eceef2]" />
            </div>
          </div>
        </Card>
      )}

      {analysisError && !isAnalyzing && (
        <Card className="mt-7 gap-0 rounded-[18px] border-[#f3caca] bg-[#fff7f7] p-4 ring-0">
          <p className="text-[11px] font-medium text-[#c53030]">{analysisError}</p>
        </Card>
      )}

      {ready && media && !isAnalyzing && (
        <Card className="mt-7 gap-0 rounded-[20px] border-[#e3e5ea] bg-white p-4 ring-0 shadow-[0_10px_35px_rgba(31,38,53,.05)] sm:p-5">
          <CardContent className="flex flex-col gap-5 px-0 py-0 sm:flex-row">
            <div className="relative h-[156px] shrink-0 overflow-hidden rounded-[14px] bg-[linear-gradient(120deg,#12151c,#252b38_60%,#14171e)] sm:w-[245px]">
              {media.thumbnail && (
                <img
                  src={media.thumbnail}
                  alt=""
                  loading="lazy"
                  referrerPolicy="no-referrer"
                  className="absolute inset-0 h-full w-full object-cover"
                  onError={(event) => {
                    event.currentTarget.style.display = 'none';
                  }}
                />
              )}
              <div className="absolute inset-0 bg-[linear-gradient(120deg,rgba(18,21,28,.25),rgba(37,43,56,.15)_60%,rgba(20,23,30,.45))]" />
              <div className="absolute -right-10 -top-14 h-36 w-36 rounded-full bg-[#ff5946]/20 blur-2xl" />
              <div className="absolute inset-x-0 bottom-0 h-2/3 bg-[linear-gradient(transparent,rgba(0,0,0,.68))]" />
              <div className="absolute left-4 top-4 rounded-md bg-[#ff4f3b] px-2 py-1 text-[8px] font-bold uppercase tracking-[.12em] text-white">Vídeo</div>
              <div className="absolute inset-0 flex items-center justify-center">
                <Button
                  size="icon-lg"
                  aria-label="Abrir vídeo"
                  onClick={() => {
                    window.open(media.url, '_blank', 'noopener,noreferrer');
                  }}
                  className="size-11 rounded-full bg-white/95 pl-0.5 text-[#ff4f3b] shadow-xl hover:bg-white"
                >
                  <PlayIcon className="size-[17px] fill-current" />
                </Button>
              </div>
              <div className="absolute inset-x-4 bottom-3 flex items-end justify-between">
                <p className="max-w-[150px] text-[10px] font-semibold leading-snug text-white">{media.channel || 'Vídeo'}</p>
                {media.durationSeconds > 0 && <span className="rounded bg-black/65 px-1.5 py-1 text-[8px] text-white">{formatClock(media.durationSeconds)}</span>}
              </div>
            </div>

            <div className="min-w-0 flex-1 py-1">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <span className="rounded-md bg-[#f0f8f4] px-2 py-1 text-[9px] font-semibold uppercase tracking-wide text-[#329268]">Vídeo encontrado</span>
                  <h2 className="mt-3 line-clamp-2 text-[17px] font-semibold leading-snug tracking-[-.015em] text-[#232630]">{media.title}</h2>
                </div>
                <div className="mt-1 hidden size-8 shrink-0 items-center justify-center rounded-full bg-[#eaf8f1] text-[#31a36e] sm:flex">
                  <CheckIcon className="size-4" />
                </div>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-[11px] text-[#9296a1]">
                <span>{media.channel || 'Canal desconhecido'}</span>
                {media.durationSeconds > 0 && (
                  <>
                    <span className="h-1 w-1 rounded-full bg-[#cfd1d7]" />
                    <span className="flex items-center gap-1.5">
                      <ClockIcon className="size-[13px]" /> {formatDuration(media.durationSeconds)}
                    </span>
                  </>
                )}
                {media.viewCount > 0 && (
                  <>
                    <span className="h-1 w-1 rounded-full bg-[#cfd1d7]" />
                    <span>{formatViews(media.viewCount)}</span>
                  </>
                )}
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {ready && playlist && !isAnalyzing && <PlaylistPreview />}

      {ready && (media || playlist) && !isAnalyzing && (
        <div className="mt-7 grid gap-7 lg:grid-cols-[1fr_1.15fr]">
          <section>
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-[12px] font-semibold text-[#40444e]">Escolha o formato</h3>
              <span className="text-[10px] text-[#a3a6ae]">{formats.length} opções</span>
            </div>

            <div className="space-y-2.5">
              {commonFormats.map((item) => {
                const selected = format === item.id;
                return (
                  <Button
                    key={item.id}
                    variant="outline"
                    onClick={() => selectFormat(item.id)}
                    className={cn(
                      'flex h-auto w-full items-center justify-start gap-0 whitespace-normal rounded-xl border p-3.5 text-left shadow-none',
                      selected
                        ? 'border-[#ff604d] bg-[#fff8f6] shadow-[0_5px_16px_rgba(255,79,59,.07)] hover:bg-[#fff8f6]'
                        : 'border-[#e3e5e9] bg-white hover:border-[#cfd2d8] hover:bg-white',
                    )}
                  >
                    <span
                      className={cn('flex h-9 w-11 items-center justify-center rounded-lg text-[10px] font-bold', selected ? 'bg-[#ff4f3b] text-white' : 'bg-[#f0f1f4] text-[#6f7380]')}
                    >
                      {item.label}
                    </span>
                    <span className="ml-3">
                      <span className="block text-xs font-semibold text-[#30343e]">{item.label}</span>
                      <span className="mt-0.5 block text-[10px] font-normal text-[#9a9da7]">{item.description}</span>
                    </span>
                    <span
                      className={cn('ml-auto flex size-4 items-center justify-center rounded-full border', selected ? 'border-[#ff4f3b] bg-[#ff4f3b] text-white' : 'border-[#cdd0d6]')}
                    >
                      {selected && <CheckIcon className="size-2.5" />}
                    </span>
                  </Button>
                );
              })}
            </div>

            <div className="mt-3">
              <Label className="mb-2 block text-[10px] font-semibold uppercase tracking-wide text-[#666a75]">Todos os formatos</Label>
              <Select value={format} onValueChange={(value) => selectFormat(String(value))}>
                <SelectTrigger className="h-11 w-full rounded-xl border-[#e3e5e9] bg-white text-[11px] text-[#4f535e] shadow-none">
                  <SelectValue placeholder="Selecione um formato" />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    <SelectLabel>Vídeo</SelectLabel>
                    {videoFormats.map((item) => (
                      <SelectItem key={item.id} value={item.id}>
                        {item.label} · {item.description}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                  <SelectGroup>
                    <SelectLabel>Áudio</SelectLabel>
                    {audioFormats.map((item) => (
                      <SelectItem key={item.id} value={item.id}>
                        {item.label} · {item.description}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </div>
          </section>

          <section>
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-[12px] font-semibold text-[#40444e]">{selectedFormat?.kind === 'video' ? 'Qualidade do vídeo' : 'Qualidade do áudio'}</h3>
              <span className="text-[10px] text-[#a3a6ae]">{selectedFormat?.lossless ? 'Sem perdas' : 'Conversão com FFmpeg'}</span>
            </div>

            {selectedFormat && !selectedFormat.lossless ? (
              <div className="grid grid-cols-2 gap-2.5">
                {qualityOptions.map((item) => {
                  const selected = quality === item.value;
                  return (
                    <Button
                      key={item.value}
                      variant="outline"
                      onClick={() => setQuality(item.value)}
                      className={cn(
                        'relative h-auto justify-start whitespace-normal rounded-xl border p-4 text-left shadow-none',
                        selected ? 'border-[#ff604d] bg-[#fff8f6] hover:bg-[#fff8f6]' : 'border-[#e3e5e9] bg-white hover:border-[#cfd2d8] hover:bg-white',
                      )}
                    >
                      {item.value === selectedFormat.defaultQuality && (
                        <span className="absolute right-2.5 top-2.5 rounded bg-[#ffebe7] px-1.5 py-0.5 text-[7px] font-bold uppercase tracking-wide text-[#ed4c38]">Padrão</span>
                      )}
                      <span className="block text-[13px] font-semibold text-[#30343e]">{item.label}</span>
                      <span className="mt-1 block text-[10px] font-normal text-[#9a9da7]">{qualityMeta(selectedFormat.kind, item.value)}</span>
                    </Button>
                  );
                })}
              </div>
            ) : (
              <div className="flex items-center gap-3 rounded-xl border border-[#d8efe4] bg-[#f4fbf7] p-4">
                <CheckIcon className="size-4 shrink-0 text-[#31a36e]" />
                <div>
                  <p className="text-[11px] font-semibold text-[#287d58]">Conversão sem perdas</p>
                  <p className="mt-0.5 text-[10px] text-[#6b8f7d]">O áudio será convertido mantendo a maior qualidade possível.</p>
                </div>
              </div>
            )}

            <motion.div
              ref={downloadButtonRef}
              whileTap={reduceMotion ? undefined : { scale: 0.99 }}
              className="mt-4 rounded-xl bg-[#f0f1f4] p-1"
            >
              <Button
                onClick={() => void download(downloadButtonRef.current?.getBoundingClientRect() ?? null)}
                disabled={downloading || !backendOnline || !selectedFormat || (playlist !== null && selectedPlaylistCount === 0)}
                className="h-[52px] w-full rounded-[10px] bg-[#191c24] text-xs font-semibold text-white shadow-[0_10px_20px_rgba(21,23,30,.15)] transition hover:bg-[#2a2d37] disabled:bg-[#30333c]"
              >
                {downloading ? (
                  <>
                    <LoaderCircleIcon className="size-4 animate-spin" />
                    Preparando download...
                  </>
                ) : (
                  <>
                    <DownloadIcon className="size-[18px]" />
                    {downloadLabel}
                  </>
                )}
              </Button>
            </motion.div>
            <div className="mt-3 flex items-center justify-center gap-2 px-2 text-[9px] text-[#9b9ea7]">
              <FolderIcon className="size-[13px] shrink-0" />
              <span className="truncate">O arquivo será salvo em {settings.downloadDir}</span>
            </div>
          </section>
        </div>
      )}

      <p className="mt-9 text-center text-[9px] leading-relaxed text-[#a6a9b1]">
        Baixe apenas conteúdos que você tem permissão para usar. Ao continuar, você concorda com os termos de uso.
      </p>
    </>
  );
}
