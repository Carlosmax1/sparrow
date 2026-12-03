import { useMemo } from 'react';
import { Link } from 'react-router';
import { CheckIcon, DownloadIcon, FileVideoIcon, FolderIcon, HistoryIcon, Trash2Icon } from 'lucide-react';

import { DownloadActions } from '@/app/components/download-actions';
import { useApp } from '@/app/providers/app-provider';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { formatDate } from '@/lib/format';
import { qualityLabel, statusInfo } from '@/lib/download';
import { cn } from '@/lib/utils';

export function DownloadHistory() {
  const { downloads, clearCompleted, formats, settings, paths } = useApp();
  const completedCount = downloads.filter((item) => item.status === 'completed').length;
  const historyDownloads = useMemo(() => [...downloads].reverse(), [downloads]);

  return (
    <>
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
              <p className="mt-1 max-w-xs text-[11px] leading-relaxed text-[#999ca6]">Adicione um vídeo na tela inicial para começar a montar seu histórico.</p>
              <Link
                to="/"
                className={cn(
                  buttonVariants({ variant: 'outline', size: 'sm' }),
                  'mt-4 rounded-lg border-[#e3e5e9] bg-white text-[10px] shadow-none',
                )}
              >
                <DownloadIcon className="size-3.5" />
                Baixar um vídeo
              </Link>
            </div>
          ) : (
            <div className="space-y-2.5">
              {historyDownloads.map((item) => {
                const status = statusInfo(item.status);
                return (
                  <div key={item.id} className="flex flex-col gap-3 rounded-xl border border-[#e6e8ec] bg-[#fbfbfc] p-3.5 sm:flex-row sm:items-center">
                    <div className="flex h-10 w-14 shrink-0 items-center justify-center rounded-lg bg-[#20242d] text-white">
                      {item.status === 'completed' ? <CheckIcon className="size-4" /> : <FileVideoIcon className="size-4" />}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="truncate text-[11px] font-semibold text-[#373b45]">{item.title || item.url}</p>
                        <span className={cn('rounded px-1.5 py-0.5 text-[8px] font-semibold uppercase tracking-wide', status.badgeClass)}>{status.label}</span>
                      </div>
                      <p className="mt-1 truncate text-[9px] text-[#9a9da6]">
                        {item.format.toUpperCase()} · {qualityLabel(formats, item.format, item.quality)} · {formatDate(item.createdAt)}
                        {item.completedAt ? ` · concluído em ${formatDate(item.completedAt)}` : ''}
                      </p>
                      {item.error && <p className="mt-1.5 line-clamp-2 text-[9px] leading-relaxed text-[#c53030]">{item.error}</p>}
                    </div>
                    <DownloadActions item={item} compact />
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
  );
}
