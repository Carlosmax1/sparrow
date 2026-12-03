import { FolderOpenIcon, PauseIcon, PlayIcon, RotateCcwIcon, Trash2Icon } from 'lucide-react';

import type { Download } from '@bindings/sparrow/internal/database';

import { useApp } from '@/app/providers/app-provider';
import { Button } from '@/components/ui/button';

export function DownloadActions({ item, compact = false }: { item: Download; compact?: boolean }) {
  const { retryDownload, openFolder, togglePause, removeDownload } = useApp();
  const completed = item.status === 'completed';
  const errored = item.status === 'error';
  const paused = item.status === 'paused';

  return (
    <div className="flex shrink-0 items-center gap-1">
      {errored && (
        <Button variant="ghost" size="icon-sm" onClick={() => void retryDownload(item)} aria-label="Tentar novamente" className="text-[#c53030] hover:bg-[#fdecec] hover:text-[#a52323]">
          <RotateCcwIcon className="size-3.5" />
        </Button>
      )}

      {completed && (
        <Button variant="ghost" size="icon-sm" onClick={() => void openFolder(item)} aria-label="Abrir pasta do arquivo" className="text-[#858995] hover:bg-[#f0f1f4] hover:text-[#282b34]">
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
}
