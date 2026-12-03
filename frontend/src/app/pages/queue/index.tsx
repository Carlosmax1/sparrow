import { DownloadIcon, ListVideoIcon } from 'lucide-react';
import { Link } from 'react-router';

import { QueueList } from '@/app/components/queue-list';
import { useApp } from '@/app/providers/app-provider';
import { buttonVariants } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { cn } from '@/lib/utils';

export function QueuePage() {
  const { queueCount } = useApp();

  return (
    <>
      <div className="mb-8">
        <p className="mb-2 text-[11px] font-semibold uppercase tracking-[.13em] text-[#ff523e]">Downloads</p>
        <h1 className="text-[30px] font-semibold tracking-[-.035em] text-[#171a22] sm:text-[36px]">Fila de downloads</h1>
        <p className="mt-2 max-w-lg text-[13px] leading-relaxed text-[#7f8390]">Acompanhe o andamento dos downloads que estão na fila.</p>
      </div>

      {queueCount === 0 ? (
        <Card className="gap-0 rounded-[18px] border-dashed border-[#dfe1e6] bg-[#fbfbfc] px-6 py-14 ring-0 shadow-none">
          <div className="flex flex-col items-center justify-center text-center">
            <div className="flex size-11 items-center justify-center rounded-full bg-[#f0f1f4] text-[#8c909b]">
              <ListVideoIcon className="size-5" />
            </div>
            <p className="mt-4 text-[13px] font-semibold text-[#40444e]">Nenhum download na fila</p>
            <p className="mt-1 max-w-xs text-[11px] leading-relaxed text-[#999ca6]">Adicione um vídeo na tela inicial para começar a acompanhar seus downloads.</p>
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
        </Card>
      ) : (
        <>
          <div className="mb-4 flex items-end justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-[13px] font-semibold text-[#30343e]">Downloads na fila</h2>
                <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-[#191c24] px-1.5 text-[9px] font-semibold text-white">{queueCount}</span>
              </div>
              <p className="mt-1 text-[10px] text-[#999ca6]">
                Os itens concluídos vão para o <Link to="/history" className="font-medium text-[#ff4f3b] hover:underline">histórico</Link>.
              </p>
            </div>
          </div>
          <QueueList />
        </>
      )}
    </>
  );
}
