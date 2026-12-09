import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { AppService } from '@bindings/sparrow/internal/service';
import type { DownloadRequest, FormatOption, MediaInfo, PlaylistInfo, QualityOption } from '@bindings/sparrow/internal/service';

import { useApp } from '@/app/providers/app-provider';
import { useQueueFlight } from '@/app/providers/queue-flight-provider';
import { errorMessage } from '@/lib/download';
import { notify } from '@/lib/toast';

type DownloadContextValue = {
  url: string;
  setUrl: (value: string) => void;
  media: MediaInfo | null;
  playlist: PlaylistInfo | null;
  selectedPlaylistURLs: string[];
  selectedPlaylistCount: number;
  togglePlaylistEntry: (url: string) => void;
  selectAllPlaylist: () => void;
  clearPlaylistSelection: () => void;
  analysisError: string;
  format: string;
  quality: string;
  isAnalyzing: boolean;
  downloading: boolean;
  formats: FormatOption[];
  selectedFormat: FormatOption | null;
  qualityOptions: QualityOption[];
  selectedQuality: QualityOption | null;
  commonFormats: FormatOption[];
  videoFormats: FormatOption[];
  audioFormats: FormatOption[];
  downloadLabel: string;
  analyze: () => Promise<void>;
  pasteUrl: () => Promise<void>;
  selectFormat: (id: string) => void;
  setQuality: (value: string) => void;
  download: (sourceRect?: DOMRect | null) => Promise<void>;
};

const DownloadContext = createContext<DownloadContextValue | null>(null);

function isPlaylistURL(raw: string) {
  try {
    const parsed = new URL(raw);
    const host = parsed.hostname.replace(/^www\./, '').toLowerCase();
    if (!['youtube.com', 'm.youtube.com', 'music.youtube.com', 'youtu.be'].includes(host)) {
      return false;
    }
    return parsed.pathname === '/playlist' || parsed.searchParams.has('list');
  } catch {
    return false;
  }
}

export function DownloadProvider({ children }: { children: ReactNode }) {
  const { formats, backendOnline, queueDownload } = useApp();
  const { flyToQueue } = useQueueFlight();

  const [url, setUrlState] = useState('');
  const [media, setMedia] = useState<MediaInfo | null>(null);
  const [playlist, setPlaylist] = useState<PlaylistInfo | null>(null);
  const [selectedPlaylistURLs, setSelectedPlaylistURLs] = useState<string[]>([]);
  const [analysisError, setAnalysisError] = useState('');
  const [format, setFormat] = useState('mp4');
  const [quality, setQuality] = useState('1080p');
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    if (formats.length === 0) return;

    const next = formats.find((item) => item.id === format) ?? formats.find((item) => item.id === 'mp4') ?? formats[0];
    if (next.id !== format) {
      setFormat(next.id);
      setQuality(next.defaultQuality);
      return;
    }

    if (!(next.qualities ?? []).some((item) => item.value === quality)) {
      setQuality(next.defaultQuality);
    }
  }, [formats, format, quality]);

  const selectedFormat = useMemo(
    () => formats.find((item) => item.id === format) ?? null,
    [formats, format],
  );
  const qualityOptions = selectedFormat?.qualities ?? [];
  const selectedQuality = qualityOptions.find((item) => item.value === quality) ?? null;
  const commonFormats = useMemo(() => formats.filter((item) => item.common), [formats]);
  const videoFormats = useMemo(() => formats.filter((item) => item.kind === 'video'), [formats]);
  const audioFormats = useMemo(() => formats.filter((item) => item.kind === 'audio'), [formats]);

  const setUrl = (value: string) => {
    setUrlState(value);
    setMedia(null);
    setPlaylist(null);
    setSelectedPlaylistURLs([]);
    setAnalysisError('');
  };

  const togglePlaylistEntry = (entryURL: string) => {
    setSelectedPlaylistURLs((current) =>
      current.includes(entryURL)
        ? current.filter((item) => item !== entryURL)
        : [...current, entryURL],
    );
  };

  const selectAllPlaylist = () => {
    setSelectedPlaylistURLs(playlist?.entries.map((entry) => entry.url) ?? []);
  };

  const clearPlaylistSelection = () => {
    setSelectedPlaylistURLs([]);
  };

  const selectFormat = (id: string) => {
    const next = formats.find((item) => item.id === id);
    if (!next) return;
    setFormat(next.id);
    setQuality(next.defaultQuality);
  };

  const analyze = async () => {
    const value = url.trim();
    if (!value || !backendOnline) return;

    setIsAnalyzing(true);
    setMedia(null);
    setPlaylist(null);
    setSelectedPlaylistURLs([]);
    setAnalysisError('');

    try {
      if (isPlaylistURL(value)) {
        const info = await AppService.AnalyzePlaylist(value);
        const entries = info.entries ?? [];
        if (entries.length === 0) {
          throw new Error('Nenhum vídeo disponível encontrado na playlist.');
        }
        setPlaylist(info);
        setSelectedPlaylistURLs(entries.map((entry) => entry.url));
      } else {
        const info = await AppService.AnalyzeURL(value);
        setMedia(info);
      }
    } catch (error) {
      const message = errorMessage(error);
      setAnalysisError(message);
      notify('Não foi possível analisar o link', message, 'error');
    } finally {
      setIsAnalyzing(false);
    }
  };

  const pasteUrl = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) {
        setUrl(text);
      }
    } catch {
      notify('Não foi possível colar', 'Use Ctrl+V ou Cmd+V no campo de URL.', 'info');
    }
  };

  const selectedQualityLabel = selectedFormat?.lossless ? '' : (selectedQuality?.label ?? quality);
  const selectedPlaylistCount = selectedPlaylistURLs.length;
  const playlistDownloadLabel =
    selectedPlaylistCount === 0
      ? 'Selecione ao menos um vídeo'
      : selectedPlaylistCount === (playlist?.entries.length ?? 0)
        ? `Baixar playlist (${selectedPlaylistCount})`
        : `Baixar ${selectedPlaylistCount} ${selectedPlaylistCount === 1 ? 'selecionado' : 'selecionados'}`;
  const downloadLabel = playlist
    ? playlistDownloadLabel
    : selectedFormat
      ? selectedFormat.kind === 'audio'
        ? selectedFormat.lossless
          ? `Baixar ${selectedFormat.label}`
          : `Baixar ${selectedFormat.label} em ${selectedQualityLabel}`
        : `Baixar ${selectedFormat.label} em ${selectedQualityLabel}`
      : 'Baixar';

  const download = async (sourceRect?: DOMRect | null) => {
    if (!selectedFormat || !backendOnline) return;

    const chosenQuality = selectedFormat.lossless ? 'lossless' : (selectedQuality?.value ?? selectedFormat.defaultQuality);

    if (playlist) {
      const selectedEntries = playlist.entries.filter((entry) => selectedPlaylistURLs.includes(entry.url));
      if (selectedEntries.length === 0) return;

      setDownloading(true);
      let added = 0;
      let failed = 0;
      try {
        for (const entry of selectedEntries) {
          try {
            await queueDownload({
              url: entry.url,
              title: entry.title,
              channel: entry.channel,
              thumbnail: entry.thumbnail,
              durationSeconds: entry.durationSeconds,
              format: selectedFormat.id,
              quality: chosenQuality,
            });
            added++;
          } catch {
            failed++;
          }
        }

        if (added > 0) {
          try {
            flyToQueue(sourceRect);
          } catch {
            // A animação nunca deve impedir a criação dos downloads.
          }
          notify(
            'Playlist adicionada',
            `${added} ${added === 1 ? 'vídeo entrou' : 'vídeos entraram'} na fila.`,
            'success',
          );
        }
        if (failed > 0) {
          notify('Alguns vídeos não foram adicionados', `${failed} item(ns) falharam.`, 'error');
        }
      } finally {
        setDownloading(false);
      }
      return;
    }

    if (!media) return;

    const request: DownloadRequest = {
      url: media.url,
      title: media.title,
      channel: media.channel,
      thumbnail: media.thumbnail,
      durationSeconds: media.durationSeconds,
      format: selectedFormat.id,
      quality: chosenQuality,
    };

    setDownloading(true);
    try {
      await queueDownload(request);
      try {
        flyToQueue(sourceRect);
      } catch {
        // A animação nunca deve impedir a criação do download.
      }
      notify(
        'Download adicionado',
        `${selectedFormat.label}${selectedFormat.lossless ? '' : ` · ${selectedQuality?.label ?? chosenQuality}`} entrou na fila.`,
        'success',
      );
    } catch (error) {
      notify('Não foi possível iniciar o download', errorMessage(error), 'error');
    } finally {
      setDownloading(false);
    }
  };

  const value: DownloadContextValue = {
    url,
    setUrl,
    media,
    playlist,
    selectedPlaylistURLs,
    selectedPlaylistCount,
    togglePlaylistEntry,
    selectAllPlaylist,
    clearPlaylistSelection,
    analysisError,
    format,
    quality,
    isAnalyzing,
    downloading,
    formats,
    selectedFormat,
    qualityOptions,
    selectedQuality,
    commonFormats,
    videoFormats,
    audioFormats,
    downloadLabel,
    analyze,
    pasteUrl,
    selectFormat,
    setQuality,
    download,
  };

  return <DownloadContext.Provider value={value}>{children}</DownloadContext.Provider>;
}

export function useDownload() {
  const context = useContext(DownloadContext);
  if (!context) {
    throw new Error('useDownload deve ser usado dentro de DownloadProvider');
  }
  return context;
}
