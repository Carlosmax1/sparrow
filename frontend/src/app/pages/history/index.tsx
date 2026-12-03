import { DownloadHistory } from '@/app/components/download-history';

export function HistoryPage() {
  return (
    <>
      <div className="mb-8">
        <p className="mb-2 text-[11px] font-semibold uppercase tracking-[.13em] text-[#ff523e]">Sua biblioteca</p>
        <h1 className="text-[30px] font-semibold tracking-[-.035em] text-[#171a22] sm:text-[36px]">Histórico de downloads</h1>
        <p className="mt-2 max-w-lg text-[13px] leading-relaxed text-[#7f8390]">Consulte os arquivos adicionados à fila e o resultado de cada download.</p>
      </div>

      <DownloadHistory />
    </>
  );
}
