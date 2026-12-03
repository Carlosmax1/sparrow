import { CheckIcon, DownloadIcon } from 'lucide-react';

import { useApp } from '@/app/providers/app-provider';
import { DownloadActions } from '@/app/components/download-actions';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { qualityLabel, statusInfo } from '@/lib/download';
import { cn } from '@/lib/utils';

export function DownloadQueue() {
  const { downloads, clearCompleted, formats } = useApp();

  if (downloads.length === 0) return null;

  return (
    <section className="mt-9 border-t border-[#e2e4e9] pt-7">
      <div className="mb-4 flex items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-[13px] font-semibold text-[#30343e]">Fila de downloads</h3>
            <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-[#191c24] px-1.5 text-[9px] font-semibold text-white">{downloads.length}</span>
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
            <Card key={item.id} className="gap-0 rounded-[14px] border-[#e3e5e9] bg-white p-4 ring-0 shadow-[0_5px_18px_rgba(31,38,53,.035)]">
              <div className="flex items-center gap-3.5">
                <div className="relative flex h-11 w-16 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-[#20242d] text-white">
                  <div className="absolute right-0 top-0 h-8 w-8 rounded-full bg-[#ff4f3b]/25 blur-lg" />
                  {completed ? <CheckIcon className="size-[17px]" /> : <DownloadIcon className="size-[17px]" />}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-[11px] font-semibold text-[#373b45]">{item.title || item.url}</p>
                      <p className="mt-1 text-[9px] text-[#9a9da6]">
                        {item.format.toUpperCase()} · {qualityLabel(formats, item.format, item.quality)} · <span className={status.textClass}>{statusText}</span>
                      </p>
                      {errored && item.error && <p className="mt-1.5 line-clamp-2 text-[9px] leading-relaxed text-[#c53030]">{item.error}</p>}
                    </div>
                    <DownloadActions item={item} />
                  </div>
                  <Progress value={item.progress} className={cn('mt-2.5 [&_[data-slot=progress-track]]:h-1.5 [&_[data-slot=progress-track]]:bg-[#eceef1]', progressIndicatorClass)} />
                </div>
              </div>
            </Card>
          );
        })}
      </div>
    </section>
  );
}
