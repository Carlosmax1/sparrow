import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { AppService } from '@bindings/sparrow/internal/service';
import type { DownloadRequest, FormatOption, MediaInfo, QualityOption } from '@bindings/sparrow/internal/service';

import { useApp } from '@/app/providers/app-provider';
import { useQueueFlight } from '@/app/providers/queue-flight-provider';
import { errorMessage } from '@/lib/download';
import { notify } from '@/lib/toast';

type DownloadContextValue = {
  url: string;
  setUrl: (value: string) => void;
  media: MediaInfo | null;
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

export function DownloadProvider({ children }: { children: ReactNode }) {
  const { formats, backendOnline, queueDownload } = useApp();
  const { flyToQueue } = useQueueFlight();

  const [url, setUrlState] = useState('');
  const [media, setMedia] = useState<MediaInfo | null>(null);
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
    setAnalysisError('');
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
    setAnalysisError('');

    try {
      const info = await AppService.AnalyzeURL(value);
      setMedia(info);
    } catch (error) {
      const message = errorMessage(error);
      setAnalysisError(message);
      notify('Não foi possível analisar o vídeo', message, 'error');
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
  const downloadLabel = selectedFormat
    ? selectedFormat.kind === 'audio'
      ? selectedFormat.lossless
        ? `Baixar ${selectedFormat.label}`
        : `Baixar ${selectedFormat.label} em ${selectedQualityLabel}`
      : `Baixar ${selectedFormat.label} em ${selectedQualityLabel}`
    : 'Baixar';

  const download = async (sourceRect?: DOMRect | null) => {
    if (!media || !selectedFormat || !backendOnline) return;

    const chosenQuality = selectedFormat.lossless ? 'lossless' : (selectedQuality?.value ?? selectedFormat.defaultQuality);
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
