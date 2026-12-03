import { useEffect, useMemo, useRef, useState } from 'react';
import { Events } from '@wailsio/runtime';
import {
  CheckIcon,
  ChevronRightIcon,
  CircleHelpIcon,
  ClockIcon,
  DownloadIcon,
  FileVideoIcon,
  FolderIcon,
  FolderOpenIcon,
  HistoryIcon,
  LinkIcon,
  LoaderCircleIcon,
  MoreHorizontalIcon,
  PauseIcon,
  PlayIcon,
  RotateCcwIcon,
  SearchIcon,
  SettingsIcon,
  SparklesIcon,
  Trash2Icon,
  XIcon,
} from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Progress } from '@/components/ui/progress';
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Toaster, toast } from '@/components/ui/toast';
import { cn } from '@/lib/utils';

import logoOnDark from './assets/sparrow-mark-white.png';
import logoOnLight from './assets/sparrow-mark.png';

import { DownloadUpdated } from '../bindings/events';
import { AppService } from '../bindings/sparrow/internal/service';
import type { DownloadRequest, FormatOption, MediaInfo, Paths, Settings } from '../bindings/sparrow/internal/service';
import type { Download } from '../bindings/sparrow/internal/database';

type View = 'download' | 'history';
type ToastType = 'success' | 'info' | 'warning' | 'error';

const navItems = [
  { id: 'download', label: 'Baixar vídeo', icon: DownloadIcon },
  { id: 'history', label: 'Histórico', icon: HistoryIcon },
  { id: 'settings', label: 'Preferências', icon: SettingsIcon },
] as const;

const fallbackSettings: Settings = {
  downloadDir: 'Downloads/Sparrow',
  simultaneous: 2,
  notifications: true,
  autoOpen: false,
};

const fallbackPaths: Paths = {
  dataDir: 'Dados locais',
  dbPath: 'sparrow.db',
  downloadDir: 'Downloads/Sparrow',
  binDir: 'bin',
  ytDlpPath: 'bin/yt-dlp/linux/yt-dlp',
  ffmpegPath: 'bin/ffmpeg/linux/bin/ffmpeg',
  ffprobePath: 'bin/ffmpeg/linux/bin/ffprobe',
};

const toggleTrackClass =
  "relative inline-block h-5 w-9 shrink-0 rounded-full bg-[#d8dbe0] transition peer-checked:bg-[#ff4f3b] peer-focus-visible:ring-3 peer-focus-visible:ring-[#ff8a7a]/40 after:absolute after:left-0.5 after:top-0.5 after:size-4 after:rounded-full after:bg-white after:shadow-sm after:transition after:content-[''] peer-checked:after:translate-x-4";

function formatDuration(totalSeconds: number) {
  if (!totalSeconds) return '';
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes} min ${seconds.toString().padStart(2, '0')} s`;
}

function formatClock(totalSeconds: number) {
  if (!totalSeconds) return '';
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  if (hours > 0) {
    return `${hours}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
  }
  return `${minutes}:${seconds.toString().padStart(2, '0')}`;
}

function formatViews(count: number) {
  if (!count) return '';
  const value = new Intl.NumberFormat('pt-BR', {
    notation: 'compact',
    maximumFractionDigits: 1,
  }).format(count);
  return `${value} visualizações`;
}

function formatDate(value: string) {
  if (!value) return '';
  const normalized = value.includes('T') ? value : `${value.replace(' ', 'T')}Z`;
  const date = new Date(normalized);
  if (Number.isNaN(date.getTime())) return value;

  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

function statusInfo(status: string) {
  switch (status) {
    case 'completed':
      return {
        label: 'Concluído',
        textClass: 'text-[#32a36e]',
        badgeClass: 'bg-[#eaf8f1] text-[#329268]',
      };
    case 'processing':
      return {
        label: 'Convertendo',
        textClass: 'text-[#7c3aed]',
        badgeClass: 'bg-[#f3efff] text-[#7c3aed]',
      };
    case 'downloading':
      return {
        label: 'Baixando',
        textClass: 'text-[#ed4c38]',
        badgeClass: 'bg-[#fff0ed] text-[#ed4c38]',
      };
    case 'paused':
      return {
        label: 'Pausado',
        textClass: 'text-[#e49635]',
        badgeClass: 'bg-[#fdf5e8] text-[#b7791f]',
      };
    case 'error':
      return {
        label: 'Erro',
        textClass: 'text-[#c53030]',
        badgeClass: 'bg-[#fdecec] text-[#c53030]',
      };
    default:
      return {
        label: 'Aguardando',
        textClass: 'text-[#8c909b]',
        badgeClass: 'bg-[#f0f1f4] text-[#6f7380]',
      };
  }
}

function qualityMeta(formatKind: string, value: string) {
  if (formatKind === 'audio') return 'Áudio';
  switch (value) {
    case 'best':
      return 'Sem limite';
    case '2160p':
      return '4K';
    case '1440p':
      return '2K';
    case '1080p':
      return 'Full HD';
    case '720p':
      return 'HD';
    default:
      return 'SD';
  }
}

function qualityLabel(formatList: FormatOption[], formatId: string, quality: string) {
  if (!quality || quality === 'lossless') return 'sem perdas';
  const selected = formatList.find((item) => item.id === formatId);
  const option = selected?.qualities?.find((item) => item.value === quality);
  return option?.label ?? quality;
}

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}

function upsertDownload(items: Download[], item: Download) {
  const index = items.findIndex((current) => current.id === item.id);
  if (index === -1) return [...items, item];
  const next = items.slice();
  next[index] = item;
  return next;
}

export function App() {
  const [view, setView] = useState<View>('download');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settings, setSettings] = useState<Settings>(fallbackSettings);
  const [settingsDraft, setSettingsDraft] = useState<Settings>(fallbackSettings);
  const [paths, setPaths] = useState<Paths>(fallbackPaths);
  const [formats, setFormats] = useState<FormatOption[]>([]);
  const [downloads, setDownloads] = useState<Download[]>([]);
  const [url, setUrl] = useState('');
  const [media, setMedia] = useState<MediaInfo | null>(null);
  const [analysisError, setAnalysisError] = useState('');
  const [format, setFormat] = useState('mp4');
  const [quality, setQuality] = useState('1080p');
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [folderPicking, setFolderPicking] = useState(false);
  const [backendOnline, setBackendOnline] = useState(false);
  const [ready, setReady] = useState(false);
  const statusRef = useRef<Map<number, string>>(new Map());
  const removingRef = useRef<Set<number>>(new Set());

  const activeNav = settingsOpen ? 'settings' : view;
  const sectionLabel = settingsOpen ? 'Preferências' : view === 'download' ? 'Baixar vídeo' : 'Histórico';
  const completedCount = downloads.filter((item) => item.status === 'completed').length;
  const hasActiveDownloads = downloads.some((item) =>
    ['queued', 'downloading', 'processing'].includes(item.status),
  );
  const historyDownloads = useMemo(() => [...downloads].reverse(), [downloads]);
  const selectedFormat = useMemo(() => formats.find((item) => item.id === format) ?? null, [formats, format]);
  const qualityOptions = selectedFormat?.qualities ?? [];
  const selectedQuality = qualityOptions.find((item) => item.value === quality) ?? null;
  const commonFormats = useMemo(() => formats.filter((item) => item.common), [formats]);
  const videoFormats = useMemo(() => formats.filter((item) => item.kind === 'video'), [formats]);
  const audioFormats = useMemo(() => formats.filter((item) => item.kind === 'audio'), [formats]);

  const notify = (title: string, description?: string, type: ToastType = 'info') => {
    toast.add({ title, description, type });
  };

  const refreshDownloads = async () => {
    try {
      const list = await AppService.ListDownloads();
      const downloaded = list ?? [];
      const visible = downloaded.filter((item) => !removingRef.current.has(item.id));
      setDownloads(visible);
      statusRef.current = new Map(visible.map((item) => [item.id, item.status]));
    } catch {
      // Keep the current UI state when the backend is unavailable.
    }
  };

  useEffect(() => {
    let alive = true;

    const load = async () => {
      try {
        const [remoteSettings, remotePaths, remoteFormats, remoteDownloads] = await Promise.all([
          AppService.GetSettings(),
          AppService.GetPaths(),
          AppService.GetFormats(),
          AppService.ListDownloads(),
        ]);

        if (!alive) return;

        const formatList = remoteFormats ?? [];
        const list = remoteDownloads ?? [];

        setSettings(remoteSettings);
        setSettingsDraft(remoteSettings);
        setPaths(remotePaths);
        setFormats(formatList);
        setDownloads(list);
        statusRef.current = new Map(list.map((item) => [item.id, item.status]));

        const defaultFormat = formatList.find((item) => item.id === 'mp4') ?? formatList[0];
        if (defaultFormat) {
          setFormat(defaultFormat.id);
          setQuality(defaultFormat.defaultQuality);
        }

        setBackendOnline(true);
      } catch {
        if (alive) setBackendOnline(false);
      } finally {
        if (alive) setReady(true);
      }
    };

    void load();

    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (!backendOnline) return;

    return Events.On(DownloadUpdated, (event) => {
      const update = event.data;
      if (!update || typeof update.id !== 'number') return;
      if (removingRef.current.has(update.id)) return;

      const previous = statusRef.current.get(update.id);
      statusRef.current.set(update.id, update.status);
      setDownloads((items) => upsertDownload(items, update));

      if (update.status === 'completed' && previous !== 'completed') {
        toast.add({
          type: 'success',
          title: 'Download concluído',
          description: update.title || update.url,
        });
      }

      if (update.status === 'error' && previous !== 'error') {
        toast.add({
          type: 'error',
          title: 'Falha no download',
          description: update.error || update.title || update.url,
        });
      }
    });
  }, [backendOnline]);

  useEffect(() => {
    if (!backendOnline || !hasActiveDownloads) return;

    const timer = window.setInterval(async () => {
      try {
        const list = await AppService.ListDownloads();
        if (!list) return;
        const visible = list.filter((item) => !removingRef.current.has(item.id));
        visible.forEach((item) => statusRef.current.set(item.id, item.status));
        setDownloads(visible);
      } catch {
        // The event stream remains the primary source; polling is only a fallback.
      }
    }, 3000);

    return () => window.clearInterval(timer);
  }, [backendOnline, hasActiveDownloads]);

  const openSettings = () => {
    setSettingsDraft(settings);
    setSettingsOpen(true);
  };

  const selectNav = (id: (typeof navItems)[number]['id']) => {
    if (id === 'settings') {
      openSettings();
      return;
    }
    setView(id);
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
        setMedia(null);
        setAnalysisError('');
      }
    } catch {
      notify('Não foi possível colar', 'Use Ctrl+V ou Cmd+V no campo de URL.', 'info');
    }
  };

  const download = async () => {
    if (!media || !selectedFormat || !backendOnline) return;

    const chosenQuality = selectedFormat.lossless ? 'lossless' : selectedQuality?.value ?? selectedFormat.defaultQuality;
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
      const created = await AppService.QueueDownload(request);
      statusRef.current.set(created.id, statusRef.current.get(created.id) ?? created.status);
      setDownloads((items) => {
        if (items.some((item) => item.id === created.id)) return items;
        return [...items, created];
      });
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

  const togglePause = async (item: Download) => {
    const resuming = item.status === 'paused';
    setDownloads((items) =>
      items.map((current) => (current.id === item.id ? { ...current, status: resuming ? 'queued' : 'paused' } : current)),
    );

    try {
      if (resuming) {
        await AppService.ResumeDownload(item.id);
      } else {
        await AppService.PauseDownload(item.id);
      }
    } catch (error) {
      notify(resuming ? 'Não foi possível retomar' : 'Não foi possível pausar', errorMessage(error), 'error');
      await refreshDownloads();
    }
  };

  const retryDownload = async (item: Download) => {
    setDownloads((items) =>
      items.map((current) =>
        current.id === item.id ? { ...current, status: 'queued', progress: 0, error: '' } : current,
      ),
    );

    try {
      await AppService.RetryDownload(item.id);
    } catch (error) {
      notify('Não foi possível tentar novamente', errorMessage(error), 'error');
      await refreshDownloads();
    }
  };

  const removeDownload = async (item: Download) => {
    removingRef.current.add(item.id);
    statusRef.current.delete(item.id);
    setDownloads((items) => items.filter((current) => current.id !== item.id));

    try {
      await AppService.DeleteDownload(item.id);
      notify('Download removido', item.title || item.url, 'info');
    } catch (error) {
      removingRef.current.delete(item.id);
      notify('Não foi possível remover o download', errorMessage(error), 'error');
      await refreshDownloads();
    }
  };

  const clearCompleted = async () => {
    if (completedCount === 0) {
      notify('Nada para limpar', 'Ainda não há downloads concluídos.', 'info');
      return;
    }

    try {
      await AppService.ClearCompletedDownloads();
      setDownloads((items) => items.filter((item) => item.status !== 'completed'));
      notify('Downloads concluídos removidos', `${completedCount} item(ns) limpo(s).`, 'success');
    } catch (error) {
      notify('Não foi possível limpar o histórico', errorMessage(error), 'error');
      await refreshDownloads();
    }
  };

  const openFolder = async (item: Download) => {
    try {
      await AppService.OpenDownloadFolder(item.id);
    } catch (error) {
      notify('Não foi possível abrir a pasta', errorMessage(error), 'error');
    }
  };

  const selectFolder = async () => {
    if (!backendOnline) {
      notify('Seletor de pastas', 'Disponível apenas no aplicativo desktop.', 'info');
      return;
    }

    setFolderPicking(true);
    try {
      const directory = await AppService.SelectDownloadFolder();
      if (directory) {
        setSettingsDraft((current) => ({ ...current, downloadDir: directory }));
      }
    } catch (error) {
      notify('Não foi possível abrir o seletor de pastas', errorMessage(error), 'error');
    } finally {
      setFolderPicking(false);
    }
  };

  const saveSettings = async () => {
    setSettings(settingsDraft);
    setSettingsOpen(false);

    if (!backendOnline) {
      notify('Preferências salvas nesta sessão', 'O backend não está conectado.', 'warning');
      return;
    }

    try {
      await AppService.SaveSettings(settingsDraft);
      notify('Preferências salvas', 'Suas configurações foram atualizadas.', 'success');
    } catch (error) {
      notify('Não foi possível salvar as preferências', errorMessage(error), 'error');
    }
  };

  const selectedQualityLabel = selectedFormat?.lossless ? '' : selectedQuality?.label ?? quality;
  const downloadLabel = selectedFormat
    ? selectedFormat.kind === 'audio'
      ? selectedFormat.lossless
        ? `Baixar ${selectedFormat.label}`
        : `Baixar ${selectedFormat.label} em ${selectedQualityLabel}`
      : `Baixar ${selectedFormat.label} em ${selectedQualityLabel}`
    : 'Baixar';

  const renderQueueActions = (item: Download, compact = false) => {
    const completed = item.status === 'completed';
    const errored = item.status === 'error';
    const paused = item.status === 'paused';

    return (
      <div className="flex shrink-0 items-center gap-1">
        {errored && (
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={() => void retryDownload(item)}
            aria-label="Tentar novamente"
            className="text-[#c53030] hover:bg-[#fdecec] hover:text-[#a52323]"
          >
            <RotateCcwIcon className="size-3.5" />
          </Button>
        )}

        {completed && (
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={() => void openFolder(item)}
            aria-label="Abrir pasta do arquivo"
            className="text-[#858995] hover:bg-[#f0f1f4] hover:text-[#282b34]"
          >
            <FolderOpenIcon className="size-3.5" />
          </Button>
        )}

        {!completed && !errored && (
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={() => void togglePause(item)}
            aria-label={paused ? 'Retomar download' : 'Pausar download'}
            className="text-[#858995] hover:bg-[#f0f1f4] hover:text-[#282b34]"
          >
            {paused ? <PlayIcon className="size-3.5" /> : <PauseIcon className="size-3.5" />}
          </Button>
        )}

        <Button
          variant="ghost"
          size="icon-sm"
          onClick={() => void removeDownload(item)}
          aria-label={compact ? 'Remover do histórico' : 'Remover da fila'}
          className="text-[#a0a3ab] hover:bg-[#fff0ed] hover:text-[#ff4f3b]"
        >
          <Trash2Icon className="size-3.5" />
        </Button>
      </div>
    );
  };

  return (
    <Toaster>
      <main className="min-h-dvh bg-[#e9ecf2] p-3 text-[#181b24] sm:p-5 lg:p-7">
        <section className="app-shell mx-auto flex min-h-[calc(100dvh-24px)] max-w-[1440px] overflow-hidden rounded-[22px] border border-white/70 bg-[#f8f9fb] shadow-[0_24px_70px_rgba(32,39,55,0.16)] sm:min-h-[calc(100dvh-40px)] lg:min-h-[calc(100dvh-56px)]">
          <aside className="hidden w-[238px] shrink-0 flex-col bg-[#15171e] px-4 py-5 text-white md:flex">
            <div className="flex h-11 items-center gap-3 px-2">
              <img
                src={logoOnDark}
                alt=""
                className="h-10 w-10 shrink-0 object-contain"
              />
              <div>
                <div className="text-[15px] font-semibold tracking-tight">Sparrow</div>
                <div className="text-[10px] uppercase tracking-[.15em] text-white/35">Video studio</div>
              </div>
            </div>

            <nav className="mt-10 space-y-1.5">
              <p className="mb-3 px-3 text-[10px] font-semibold uppercase tracking-[.16em] text-white/30">
                Menu
              </p>
              {navItems.map((item) => {
                const active = activeNav === item.id;
                return (
                  <Button
                    key={item.id}
                    variant="ghost"
                    onClick={() => selectNav(item.id)}
                    className={cn(
                      'group h-auto w-full justify-start gap-3 rounded-xl px-3 py-3 text-left text-[13px] font-normal text-white/50 transition hover:bg-white/[.05] hover:text-white/80',
                      active && 'bg-white/[.09] font-medium text-white hover:bg-white/[.09] hover:text-white',
                    )}
                  >
                    <item.icon className={cn('size-[18px]', active && 'text-[#ff5a45]')} />
                    {item.label}
                    {active && <span className="ml-auto h-1.5 w-1.5 rounded-full bg-[#ff5a45]" />}
                  </Button>
                );
              })}
            </nav>

            <div className="mt-auto">
              <div className="mb-4 rounded-2xl border border-white/[.07] bg-white/[.04] p-4">
                <div className="mb-3 flex h-8 w-8 items-center justify-center rounded-lg bg-[#ff5a45]/15 text-[#ff715f]">
                  <SparklesIcon className="size-[17px]" />
                </div>
                <p className="text-xs font-medium text-white/85">Downloads ilimitados</p>
                <p className="mt-1.5 text-[10px] leading-relaxed text-white/35">
                  Baixe vídeos e converta o áudio com alta qualidade.
                </p>
              </div>
              <Button
                variant="ghost"
                onClick={() => notify('Ajuda e suporte', 'Central de ajuda em breve.', 'info')}
                className="h-auto w-full justify-start gap-3 px-3 py-2.5 text-xs font-normal text-white/40 hover:bg-transparent hover:text-white/75"
              >
                <CircleHelpIcon className="size-[17px]" />
                Ajuda e suporte
              </Button>
            </div>
          </aside>

          <div className="flex min-w-0 flex-1 flex-col">
            <header className="flex min-h-[72px] shrink-0 items-center justify-between border-b border-[#e7e8ec] px-5 sm:px-8 lg:px-10">
              <div className="flex items-center gap-2.5 md:hidden">
                <img
                  src={logoOnLight}
                  alt=""
                  className="h-9 w-9 shrink-0 object-contain"
                />
                <span className="text-sm font-semibold">Sparrow</span>
              </div>
              <p className="hidden text-xs text-[#8a8e9b] md:block">
                Workspace <span className="mx-2 text-[#c8cad1]">/</span>
                <span className="font-medium text-[#4f5360]">{sectionLabel}</span>
              </p>

              <div className="flex items-center gap-2 sm:gap-3">
                <div
                  className={cn(
                    'hidden items-center gap-2 rounded-full border border-[#e6e7eb] bg-white px-3 py-2 text-[11px] text-[#707481] shadow-sm sm:flex',
                    ready && !backendOnline && 'text-[#a06a1d]',
                  )}
                >
                  <span
                    className={cn(
                      'h-1.5 w-1.5 rounded-full bg-[#35b979]',
                      !ready && 'bg-[#a0a3ab]',
                      ready && !backendOnline && 'bg-[#e5a249]',
                    )}
                  />
                  {!ready ? 'Conectando...' : backendOnline ? 'Sistema online' : 'Backend offline'}
                </div>

                <div className="flex items-center gap-1 md:hidden">
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label="Baixar vídeo"
                    onClick={() => setView('download')}
                    className={cn('text-[#777b87]', view === 'download' && !settingsOpen && 'bg-[#f0f1f4] text-[#20232b]')}
                  >
                    <DownloadIcon />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label="Histórico"
                    onClick={() => setView('history')}
                    className={cn('text-[#777b87]', view === 'history' && !settingsOpen && 'bg-[#f0f1f4] text-[#20232b]')}
                  >
                    <HistoryIcon />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label="Preferências"
                    onClick={openSettings}
                    className={cn('text-[#777b87]', settingsOpen && 'bg-[#f0f1f4] text-[#20232b]')}
                  >
                    <SettingsIcon />
                  </Button>
                </div>

                <Button
                  variant="outline"
                  size="icon"
                  aria-label="Mais opções"
                  onClick={() => notify('Mais opções', 'Em breve.', 'info')}
                  className="rounded-full border-[#e6e7eb] bg-white text-[#777b87] shadow-sm hover:border-[#cacdd4] hover:text-[#20232b]"
                >
                  <MoreHorizontalIcon />
                </Button>
              </div>
            </header>

            <div className="flex-1 overflow-auto">
              <div className="mx-auto max-w-[1040px] px-5 py-8 sm:px-8 lg:px-12 lg:py-11">
                {view === 'download' ? (
                  <>
                    <div className="mb-8">
                      <p className="mb-2 text-[11px] font-semibold uppercase tracking-[.13em] text-[#ff523e]">
                        Novo download
                      </p>
                      <h1 className="text-[30px] font-semibold tracking-[-.035em] text-[#171a22] sm:text-[36px]">
                        Baixe seu vídeo
                      </h1>
                      <p className="mt-2 max-w-lg text-[13px] leading-relaxed text-[#7f8390]">
                        Cole a URL do vídeo, escolha o formato ideal e faça o download em poucos cliques.
                      </p>
                    </div>

                    <Card className="gap-0 rounded-[18px] border-[#e4e6eb] bg-white px-2 py-2 ring-0 shadow-[0_8px_32px_rgba(31,38,53,.06)]">
                      <CardContent className="flex-col gap-2 px-0 py-0 sm:flex-row sm:items-center">
                        <div className="flex min-w-0 flex-1 items-center gap-3 px-3">
                          <LinkIcon className="size-5 shrink-0 text-[#a2a6b0]" />
                          <Input
                            value={url}
                            onChange={(event) => {
                              setUrl(event.target.value);
                              setMedia(null);
                              setAnalysisError('');
                            }}
                            onKeyDown={(event) => event.key === 'Enter' && void analyze()}
                            aria-label="URL do vídeo"
                            placeholder="Cole aqui a URL do vídeo do YouTube"
                            className="h-12 min-w-0 flex-1 border-0 bg-transparent px-0 text-[13px] text-[#414550] shadow-none outline-none placeholder:text-[#b2b5bd] focus-visible:ring-0"
                          />
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={pasteUrl}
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
                          {isAnalyzing ? (
                            <LoaderCircleIcon className="size-4 animate-spin" />
                          ) : (
                            <SearchIcon className="size-4" />
                          )}
                          {isAnalyzing ? 'Analisando...' : 'Analisar vídeo'}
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
                            <div className="absolute left-4 top-4 rounded-md bg-[#ff4f3b] px-2 py-1 text-[8px] font-bold uppercase tracking-[.12em] text-white">
                              Vídeo
                            </div>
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
                              <p className="max-w-[150px] text-[10px] font-semibold leading-snug text-white">
                                {media.channel || 'Vídeo'}
                              </p>
                              {media.durationSeconds > 0 && (
                                <span className="rounded bg-black/65 px-1.5 py-1 text-[8px] text-white">
                                  {formatClock(media.durationSeconds)}
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="min-w-0 flex-1 py-1">
                            <div className="flex items-start justify-between gap-4">
                              <div>
                                <span className="rounded-md bg-[#f0f8f4] px-2 py-1 text-[9px] font-semibold uppercase tracking-wide text-[#329268]">
                                  Vídeo encontrado
                                </span>
                                <h2 className="mt-3 line-clamp-2 text-[17px] font-semibold leading-snug tracking-[-.015em] text-[#232630]">
                                  {media.title}
                                </h2>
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

                    {ready && media && !isAnalyzing && (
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
                                    className={cn(
                                      'flex h-9 w-11 items-center justify-center rounded-lg text-[10px] font-bold',
                                      selected ? 'bg-[#ff4f3b] text-white' : 'bg-[#f0f1f4] text-[#6f7380]',
                                    )}
                                  >
                                    {item.label}
                                  </span>
                                  <span className="ml-3">
                                    <span className="block text-xs font-semibold text-[#30343e]">{item.label}</span>
                                    <span className="mt-0.5 block text-[10px] font-normal text-[#9a9da7]">
                                      {item.description}
                                    </span>
                                  </span>
                                  <span
                                    className={cn(
                                      'ml-auto flex size-4 items-center justify-center rounded-full border',
                                      selected ? 'border-[#ff4f3b] bg-[#ff4f3b] text-white' : 'border-[#cdd0d6]',
                                    )}
                                  >
                                    {selected && <CheckIcon className="size-2.5" />}
                                  </span>
                                </Button>
                              );
                            })}
                          </div>

                          <div className="mt-3">
                            <Label className="mb-2 block text-[10px] font-semibold uppercase tracking-wide text-[#666a75]">
                              Todos os formatos
                            </Label>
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
                            <h3 className="text-[12px] font-semibold text-[#40444e]">
                              {selectedFormat?.kind === 'video' ? 'Qualidade do vídeo' : 'Qualidade do áudio'}
                            </h3>
                            <span className="text-[10px] text-[#a3a6ae]">
                              {selectedFormat?.lossless ? 'Sem perdas' : 'Conversão com FFmpeg'}
                            </span>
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
                                      selected
                                        ? 'border-[#ff604d] bg-[#fff8f6] hover:bg-[#fff8f6]'
                                        : 'border-[#e3e5e9] bg-white hover:border-[#cfd2d8] hover:bg-white',
                                    )}
                                  >
                                    {item.value === selectedFormat.defaultQuality && (
                                      <span className="absolute right-2.5 top-2.5 rounded bg-[#ffebe7] px-1.5 py-0.5 text-[7px] font-bold uppercase tracking-wide text-[#ed4c38]">
                                        Padrão
                                      </span>
                                    )}
                                    <span className="block text-[13px] font-semibold text-[#30343e]">{item.label}</span>
                                    <span className="mt-1 block text-[10px] font-normal text-[#9a9da7]">
                                      {qualityMeta(selectedFormat.kind, item.value)}
                                    </span>
                                  </Button>
                                );
                              })}
                            </div>
                          ) : (
                            <div className="flex items-center gap-3 rounded-xl border border-[#d8efe4] bg-[#f4fbf7] p-4">
                              <CheckIcon className="size-4 shrink-0 text-[#31a36e]" />
                              <div>
                                <p className="text-[11px] font-semibold text-[#287d58]">Conversão sem perdas</p>
                                <p className="mt-0.5 text-[10px] text-[#6b8f7d]">
                                  O áudio será convertido mantendo a maior qualidade possível.
                                </p>
                              </div>
                            </div>
                          )}

                          <div className="mt-4 rounded-xl bg-[#f0f1f4] p-1">
                            <Button
                              onClick={() => void download()}
                              disabled={downloading || !backendOnline || !selectedFormat}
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
                          </div>
                          <div className="mt-3 flex items-center justify-center gap-2 px-2 text-[9px] text-[#9b9ea7]">
                            <FolderIcon className="size-[13px] shrink-0" />
                            <span className="truncate">O arquivo será salvo em {settings.downloadDir}</span>
                          </div>
                        </section>
                      </div>
                    )}

                    {downloads.length > 0 && (
                      <section className="mt-9 border-t border-[#e2e4e9] pt-7">
                        <div className="mb-4 flex items-end justify-between gap-4">
                          <div>
                            <div className="flex items-center gap-2">
                              <h3 className="text-[13px] font-semibold text-[#30343e]">Fila de downloads</h3>
                              <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-[#191c24] px-1.5 text-[9px] font-semibold text-white">
                                {downloads.length}
                              </span>
                            </div>
                            <p className="mt-1 text-[10px] text-[#999ca6]">
                              {downloads.some((item) => item.status === 'downloading' || item.status === 'processing')
                                ? 'Seus arquivos estão sendo processados'
                                : 'Acompanhe o andamento dos seus arquivos'}
                            </p>
                          </div>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => void clearCompleted()}
                            className="h-auto px-0 text-[10px] font-medium text-[#8c909b] hover:bg-transparent hover:text-[#ff4f3b]"
                          >
                            Limpar concluídos
                          </Button>
                        </div>

                        <div className="space-y-2.5">
                          {downloads.map((item) => {
                            const completed = item.status === 'completed';
                            const paused = item.status === 'paused';
                            const queued = item.status === 'queued';
                            const processing = item.status === 'processing';
                            const errored = item.status === 'error';
                            const status = statusInfo(item.status);
                            const progressIndicatorClass = completed
                              ? '[&_[data-slot=progress-indicator]]:bg-[#35ad76]'
                              : paused
                                ? '[&_[data-slot=progress-indicator]]:bg-[#e5a249]'
                                : processing
                                  ? '[&_[data-slot=progress-indicator]]:bg-[#8b5cf6]'
                                  : errored
                                    ? '[&_[data-slot=progress-indicator]]:bg-[#e5484d]'
                                    : queued
                                      ? '[&_[data-slot=progress-indicator]]:bg-[#c8cad1]'
                                      : '[&_[data-slot=progress-indicator]]:bg-[#ff4f3b]';
                            const statusText = completed
                              ? 'Concluído'
                              : errored
                                ? 'Erro'
                                : processing
                                  ? 'Convertendo...'
                                  : paused
                                    ? 'Pausado'
                                    : queued
                                      ? 'Aguardando...'
                                      : item.speed
                                        ? `${Math.round(item.progress)}% · ${item.speed}`
                                        : `${Math.round(item.progress)}%`;

                            return (
                              <Card
                                key={item.id}
                                className="gap-0 rounded-[14px] border-[#e3e5e9] bg-white p-4 ring-0 shadow-[0_5px_18px_rgba(31,38,53,.035)]"
                              >
                                <div className="flex items-center gap-3.5">
                                  <div className="relative flex h-11 w-16 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-[#20242d] text-white">
                                    <div className="absolute right-0 top-0 h-8 w-8 rounded-full bg-[#ff4f3b]/25 blur-lg" />
                                    {completed ? <CheckIcon className="size-[17px]" /> : <DownloadIcon className="size-[17px]" />}
                                  </div>
                                  <div className="min-w-0 flex-1">
                                    <div className="flex items-start justify-between gap-3">
                                      <div className="min-w-0">
                                        <p className="truncate text-[11px] font-semibold text-[#373b45]">
                                          {item.title || item.url}
                                        </p>
                                        <p className="mt-1 text-[9px] text-[#9a9da6]">
                                          {item.format.toUpperCase()} · {qualityLabel(formats, item.format, item.quality)} ·{' '}
                                          <span className={status.textClass}>{statusText}</span>
                                        </p>
                                        {errored && item.error && (
                                          <p className="mt-1.5 line-clamp-2 text-[9px] leading-relaxed text-[#c53030]">
                                            {item.error}
                                          </p>
                                        )}
                                      </div>
                                      {renderQueueActions(item)}
                                    </div>
                                    <Progress
                                      value={item.progress}
                                      className={cn(
                                        'mt-2.5 [&_[data-slot=progress-track]]:h-1.5 [&_[data-slot=progress-track]]:bg-[#eceef1]',
                                        progressIndicatorClass,
                                      )}
                                    />
                                  </div>
                                </div>
                              </Card>
                            );
                          })}
                        </div>
                      </section>
                    )}

                    <p className="mt-9 text-center text-[9px] leading-relaxed text-[#a6a9b1]">
                      Baixe apenas conteúdos que você tem permissão para usar. Ao continuar, você concorda com os termos de uso.
                    </p>
                  </>
                ) : (
                  <>
                    <div className="mb-8">
                      <p className="mb-2 text-[11px] font-semibold uppercase tracking-[.13em] text-[#ff523e]">
                        Sua biblioteca
                      </p>
                      <h1 className="text-[30px] font-semibold tracking-[-.035em] text-[#171a22] sm:text-[36px]">
                        Histórico de downloads
                      </h1>
                      <p className="mt-2 max-w-lg text-[13px] leading-relaxed text-[#7f8390]">
                        Consulte os arquivos adicionados à fila e o resultado de cada download.
                      </p>
                    </div>

                    <Card className="gap-0 rounded-[18px] border-[#e4e6eb] bg-white ring-0 shadow-[0_8px_32px_rgba(31,38,53,.06)]">
                      <CardHeader className="border-b border-[#eceef1] px-5 py-4 sm:px-6">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div>
                            <CardTitle className="text-[14px] text-[#30343e]">Todos os downloads</CardTitle>
                            <CardDescription className="mt-1 text-[10px] text-[#999ca6]">
                              {downloads.length} registro(s) · {completedCount} concluído(s)
                            </CardDescription>
                          </div>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => void clearCompleted()}
                            disabled={completedCount === 0}
                            className="rounded-lg border-[#e3e5e9] bg-white text-[10px] text-[#707481] shadow-none hover:bg-[#f7f7f9]"
                          >
                            <Trash2Icon className="size-3.5" />
                            Limpar concluídos
                          </Button>
                        </div>
                      </CardHeader>

                      <CardContent className="px-5 py-5 sm:px-6">
                        {historyDownloads.length === 0 ? (
                          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#dfe1e6] bg-[#fbfbfc] px-6 py-14 text-center">
                            <div className="flex size-11 items-center justify-center rounded-full bg-[#f0f1f4] text-[#8c909b]">
                              <HistoryIcon className="size-5" />
                            </div>
                            <p className="mt-4 text-[13px] font-semibold text-[#40444e]">Nenhum download ainda</p>
                            <p className="mt-1 max-w-xs text-[11px] leading-relaxed text-[#999ca6]">
                              Adicione um vídeo na tela inicial para começar a montar seu histórico.
                            </p>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => setView('download')}
                              className="mt-4 rounded-lg border-[#e3e5e9] bg-white text-[10px] shadow-none"
                            >
                              <DownloadIcon className="size-3.5" />
                              Baixar um vídeo
                            </Button>
                          </div>
                        ) : (
                          <div className="space-y-2.5">
                            {historyDownloads.map((item) => {
                              const status = statusInfo(item.status);
                              return (
                                <div
                                  key={item.id}
                                  className="flex flex-col gap-3 rounded-xl border border-[#e6e8ec] bg-[#fbfbfc] p-3.5 sm:flex-row sm:items-center"
                                >
                                  <div className="flex h-10 w-14 shrink-0 items-center justify-center rounded-lg bg-[#20242d] text-white">
                                    {item.status === 'completed' ? (
                                      <CheckIcon className="size-4" />
                                    ) : (
                                      <FileVideoIcon className="size-4" />
                                    )}
                                  </div>
                                  <div className="min-w-0 flex-1">
                                    <div className="flex flex-wrap items-center gap-2">
                                      <p className="truncate text-[11px] font-semibold text-[#373b45]">
                                        {item.title || item.url}
                                      </p>
                                      <span
                                        className={cn(
                                          'rounded px-1.5 py-0.5 text-[8px] font-semibold uppercase tracking-wide',
                                          status.badgeClass,
                                        )}
                                      >
                                        {status.label}
                                      </span>
                                    </div>
                                    <p className="mt-1 truncate text-[9px] text-[#9a9da6]">
                                      {item.format.toUpperCase()} · {qualityLabel(formats, item.format, item.quality)} · {formatDate(item.createdAt)}
                                      {item.completedAt ? ` · concluído em ${formatDate(item.completedAt)}` : ''}
                                    </p>
                                    {item.error && (
                                      <p className="mt-1.5 line-clamp-2 text-[9px] leading-relaxed text-[#c53030]">
                                        {item.error}
                                      </p>
                                    )}
                                  </div>
                                  {renderQueueActions(item, true)}
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </CardContent>
                    </Card>

                    <div className="mt-5 flex min-w-0 flex-col items-center justify-between gap-2 rounded-xl border border-[#e6e8ec] bg-white/60 px-4 py-3 text-[9px] text-[#9b9ea7] sm:flex-row">
                      <span className="flex min-w-0 max-w-full items-center gap-2">
                        <FolderIcon className="size-3.5 shrink-0" />
                        <span className="truncate">Pasta de downloads: {settings.downloadDir}</span>
                      </span>
                      <span className="max-w-full truncate">Banco local: {paths.dbPath}</span>
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>
        </section>

        <Dialog open={settingsOpen} onOpenChange={setSettingsOpen}>
          <DialogContent
            showCloseButton={false}
            className="max-w-[430px] gap-0 overflow-hidden rounded-[22px] border-white/70 bg-[#f9fafb] p-2 ring-white/70 shadow-[0_28px_80px_rgba(18,21,29,.28)] sm:max-w-[430px]"
          >
            <div className="rounded-[17px] bg-white p-5 sm:p-6">
              <DialogHeader className="flex-row items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="flex size-10 items-center justify-center rounded-xl bg-[#fff0ed] text-[#ff4f3b]">
                    <SettingsIcon className="size-[19px]" />
                  </div>
                  <div>
                    <DialogTitle className="text-[16px] font-semibold text-[#252832]">Configurações</DialogTitle>
                    <DialogDescription className="mt-0.5 text-[10px] text-[#979aa4]">
                      Personalize seus downloads
                    </DialogDescription>
                  </div>
                </div>
                <DialogClose
                  render={
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      className="text-[#9498a2] hover:bg-[#f0f1f3] hover:text-[#333640]"
                    />
                  }
                >
                  <XIcon className="size-4" />
                  <span className="sr-only">Fechar configurações</span>
                </DialogClose>
              </DialogHeader>

              <div className="mt-6 space-y-5">
                <div>
                  <Label className="mb-2 block text-[10px] font-semibold uppercase tracking-wide text-[#666a75]">
                    Pasta de destino
                  </Label>
                  <div className="flex h-11 items-center gap-2.5 rounded-xl border border-[#e2e4e8] bg-[#f8f9fa] px-3 text-[11px] text-[#60646f]">
                    <FolderIcon className="size-4 shrink-0" />
                    <span className="min-w-0 flex-1 truncate">{settingsDraft.downloadDir}</span>
                    <Button
                      variant="ghost"
                      size="xs"
                      onClick={() => void selectFolder()}
                      disabled={folderPicking}
                      className="h-auto px-0 text-[11px] font-semibold text-[#ff4f3b] hover:bg-transparent hover:text-[#e0412f]"
                    >
                      {folderPicking ? 'Abrindo...' : 'Alterar'}
                    </Button>
                  </div>
                </div>

                <div>
                  <Label
                    htmlFor="simultaneous"
                    className="mb-2 block text-[10px] font-semibold uppercase tracking-wide text-[#666a75]"
                  >
                    Downloads simultâneos
                  </Label>
                  <Select
                    value={String(settingsDraft.simultaneous)}
                    onValueChange={(value) =>
                      setSettingsDraft((current) => ({
                        ...current,
                        simultaneous: Number(value),
                      }))
                    }
                  >
                    <SelectTrigger
                      id="simultaneous"
                      className="h-11 w-full rounded-xl border-[#e2e4e8] bg-[#f8f9fa] text-[11px] text-[#4f535e] shadow-none"
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="1">1 arquivo por vez</SelectItem>
                      <SelectItem value="2">2 arquivos por vez</SelectItem>
                      <SelectItem value="3">3 arquivos por vez</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="divide-y divide-[#eceef1] rounded-xl border border-[#e2e4e8] px-3">
                  <Label className="flex cursor-pointer items-center justify-between gap-4 py-3.5 font-normal">
                    <span>
                      <span className="block text-[11px] font-medium text-[#424650]">Notificações</span>
                      <span className="mt-0.5 block text-[9px] font-normal text-[#9a9da5]">
                        Avisar quando um download terminar
                      </span>
                    </span>
                    <Input
                      type="checkbox"
                      checked={settingsDraft.notifications}
                      onChange={(event) =>
                        setSettingsDraft((current) => ({
                          ...current,
                          notifications: event.target.checked,
                        }))
                      }
                      className="peer sr-only h-px w-px p-0"
                    />
                    <span aria-hidden="true" className={toggleTrackClass} />
                  </Label>
                  <Label className="flex cursor-pointer items-center justify-between gap-4 py-3.5 font-normal">
                    <span>
                      <span className="block text-[11px] font-medium text-[#424650]">
                        Abrir pasta automaticamente
                      </span>
                      <span className="mt-0.5 block text-[9px] font-normal text-[#9a9da5]">
                        Abrir a pasta após concluir
                      </span>
                    </span>
                    <Input
                      type="checkbox"
                      checked={settingsDraft.autoOpen}
                      onChange={(event) =>
                        setSettingsDraft((current) => ({
                          ...current,
                          autoOpen: event.target.checked,
                        }))
                      }
                      className="peer sr-only h-px w-px p-0"
                    />
                    <span aria-hidden="true" className={toggleTrackClass} />
                  </Label>
                </div>
              </div>

              <Button
                onClick={() => void saveSettings()}
                className="mt-6 h-11 w-full rounded-xl bg-[#191c24] text-[11px] font-semibold text-white hover:bg-[#2a2d37]"
              >
                Salvar configurações
              </Button>

              <div className="mt-4 flex min-w-0 items-center justify-center gap-2 px-2 text-[9px] text-[#a0a3ab]">
                <ChevronRightIcon className="size-3 shrink-0" />
                <span className="truncate">Banco local: {paths.dbPath}</span>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      </main>
    </Toaster>
  );
}
