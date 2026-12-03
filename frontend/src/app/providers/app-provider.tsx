import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
} from 'react';
import { Events } from '@wailsio/runtime';

import { DownloadUpdated } from '@bindings/events';
import type { Download } from '@bindings/sparrow/internal/database';
import { AppService } from '@bindings/sparrow/internal/service';
import type { DownloadRequest, FormatOption, Paths, Settings } from '@bindings/sparrow/internal/service';

import { errorMessage, upsertDownload } from '@/lib/download';
import { notify } from '@/lib/toast';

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

type AppContextValue = {
  ready: boolean;
  backendOnline: boolean;
  settings: Settings;
  settingsDraft: Settings;
  setSettingsDraft: Dispatch<SetStateAction<Settings>>;
  paths: Paths;
  formats: FormatOption[];
  downloads: Download[];
  queueItems: Download[];
  queueCount: number;
  folderPicking: boolean;
  refreshDownloads: () => Promise<void>;
  queueDownload: (request: DownloadRequest) => Promise<Download>;
  togglePause: (item: Download) => Promise<void>;
  retryDownload: (item: Download) => Promise<void>;
  removeDownload: (item: Download) => Promise<void>;
  clearCompleted: () => Promise<void>;
  openFolder: (item: Download) => Promise<void>;
  saveSettings: () => Promise<void>;
  selectFolder: () => Promise<void>;
};

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<Settings>(fallbackSettings);
  const [settingsDraft, setSettingsDraft] = useState<Settings>(fallbackSettings);
  const [paths, setPaths] = useState<Paths>(fallbackPaths);
  const [formats, setFormats] = useState<FormatOption[]>([]);
  const [downloads, setDownloads] = useState<Download[]>([]);
  const [folderPicking, setFolderPicking] = useState(false);
  const [backendOnline, setBackendOnline] = useState(false);
  const [ready, setReady] = useState(false);

  const statusRef = useRef<Map<number, string>>(new Map());
  const removingRef = useRef<Set<number>>(new Set());

  const hasActiveDownloads = useMemo(
    () => downloads.some((item) => ['queued', 'downloading', 'processing'].includes(item.status)),
    [downloads],
  );
  const completedCount = useMemo(
    () => downloads.filter((item) => item.status === 'completed').length,
    [downloads],
  );
  const queueItems = useMemo(
    () => downloads.filter((item) => item.status !== 'completed'),
    [downloads],
  );
  const queueCount = queueItems.length;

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
        notify('Download concluído', update.title || update.url, 'success');
      }

      if (update.status === 'error' && previous !== 'error') {
        notify('Falha no download', update.error || update.title || update.url, 'error');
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

  const queueDownload = async (request: DownloadRequest): Promise<Download> => {
    const created = await AppService.QueueDownload(request);
    statusRef.current.set(created.id, statusRef.current.get(created.id) ?? created.status);
    setDownloads((items) => {
      if (items.some((item) => item.id === created.id)) return items;
      return [...items, created];
    });
    return created;
  };

  const togglePause = async (item: Download) => {
    const resuming = item.status === 'paused';
    setDownloads((items) =>
      items.map((current) =>
        current.id === item.id ? { ...current, status: resuming ? 'queued' : 'paused' } : current,
      ),
    );

    try {
      if (resuming) {
        await AppService.ResumeDownload(item.id);
      } else {
        await AppService.PauseDownload(item.id);
      }
    } catch (error) {
      notify(
        resuming ? 'Não foi possível retomar' : 'Não foi possível pausar',
        errorMessage(error),
        'error',
      );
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

  const saveSettings = async () => {
    setSettings(settingsDraft);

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

  const value: AppContextValue = {
    ready,
    backendOnline,
    settings,
    settingsDraft,
    setSettingsDraft,
    paths,
    formats,
    downloads,
    queueItems,
    queueCount,
    folderPicking,
    refreshDownloads,
    queueDownload,
    togglePause,
    retryDownload,
    removeDownload,
    clearCompleted,
    openFolder,
    saveSettings,
    selectFolder,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp deve ser usado dentro de AppProvider');
  }
  return context;
}
