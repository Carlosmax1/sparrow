import type { Download } from '@bindings/sparrow/internal/database';
import type { FormatOption } from '@bindings/sparrow/internal/service';

export function statusInfo(status: string) {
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

export function qualityMeta(formatKind: string, value: string) {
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

export function qualityLabel(formatList: FormatOption[], formatId: string, quality: string) {
  if (!quality || quality === 'lossless') return 'sem perdas';
  const selected = formatList.find((item) => item.id === formatId);
  const option = selected?.qualities?.find((item) => item.value === quality);
  return option?.label ?? quality;
}

export function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}

export function upsertDownload(items: Download[], item: Download) {
  const index = items.findIndex((current) => current.id === item.id);
  if (index === -1) return [...items, item];
  const next = items.slice();
  next[index] = item;
  return next;
}
