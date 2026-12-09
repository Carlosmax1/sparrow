import { ListVideoIcon } from 'lucide-react';

import { useDownload } from '@/app/providers/download-provider';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { formatClock } from '@/lib/format';
import { cn } from '@/lib/utils';

export function PlaylistPreview() {
  const {
    playlist,
    selectedPlaylistURLs,
    selectedPlaylistCount,
    togglePlaylistEntry,
    selectAllPlaylist,
    clearPlaylistSelection,
  } = useDownload();

  if (!playlist) return null;

  const selected = new Set(selectedPlaylistURLs);
  const allSelected = playlist.entries.length > 0 && selectedPlaylistCount === playlist.entries.length;
  const videoCount = `${playlist.entries.length} ${playlist.entries.length === 1 ? 'vídeo' : 'vídeos'}`;
  const selectedLabel = `${selectedPlaylistCount} de ${playlist.entries.length} ${playlist.entries.length === 1 ? 'selecionado' : 'selecionados'}`;

  return (
    <>
      <Card className="mt-7 gap-0 rounded-[20px] border-[#e3e5ea] bg-white p-4 ring-0 shadow-[0_10px_35px_rgba(31,38,53,.05)] sm:p-5">
        <CardContent className="flex flex-col gap-4 px-0 py-0 sm:flex-row sm:items-center">
          <div className="relative h-[92px] w-full shrink-0 overflow-hidden rounded-[12px] bg-[linear-gradient(120deg,#12151c,#252b38_60%,#14171e)] sm:w-[164px]">
            {playlist.thumbnail ? (
              <img
                src={playlist.thumbnail}
                alt=""
                loading="lazy"
                referrerPolicy="no-referrer"
                className="absolute inset-0 h-full w-full object-cover"
                onError={(event) => {
                  event.currentTarget.style.display = 'none';
                }}
              />
            ) : (
              <div className="absolute inset-0 flex items-center justify-center text-white/70">
                <ListVideoIcon className="size-7" />
              </div>
            )}
            <div className="absolute inset-0 bg-[linear-gradient(120deg,rgba(18,21,28,.25),rgba(37,43,56,.15)_60%,rgba(20,23,30,.45))]" />
            <div className="absolute left-3 top-3 rounded-md bg-[#ff4f3b] px-2 py-1 text-[8px] font-bold uppercase tracking-[.12em] text-white">Playlist</div>
          </div>

          <div className="min-w-0 flex-1">
            <h2 className="line-clamp-2 text-[17px] font-semibold leading-snug tracking-[-.015em] text-[#232630]">{playlist.title}</h2>
            <p className="mt-2 text-[11px] text-[#9296a1]">
              {playlist.channel || 'Canal desconhecido'} <span className="mx-1.5 text-[#cfd1d7]">·</span> {videoCount}
            </p>
            <p className="mt-1 text-[10px] text-[#9a9da6]">{selectedLabel}</p>
          </div>

          <div className="flex shrink-0 flex-wrap gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={selectAllPlaylist}
              disabled={allSelected}
              className="rounded-lg border-[#e3e5e9] bg-white text-[10px] text-[#707481] shadow-none hover:bg-[#f7f7f9]"
            >
              Selecionar todos
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={clearPlaylistSelection}
              disabled={selectedPlaylistCount === 0}
              className="rounded-lg text-[10px] text-[#8c909b] hover:bg-[#f7f7f9] hover:text-[#ff4f3b]"
            >
              Limpar
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card className="mt-3 gap-0 rounded-[18px] border-[#e4e6eb] bg-white p-3 ring-0 shadow-[0_8px_32px_rgba(31,38,53,.04)]">
        <CardContent className="px-0 py-0">
          <div className="max-h-[420px] space-y-2 overflow-auto pr-1">
            {playlist.entries.map((entry, index) => {
              const isSelected = selected.has(entry.url);
              return (
                <label
                  key={`${entry.url}-${index}`}
                  className={cn(
                    'flex cursor-pointer items-center gap-3 rounded-xl border p-2.5 transition',
                    isSelected ? 'border-[#ff604d] bg-[#fff8f6]' : 'border-[#e6e8ec] bg-[#fbfbfc] hover:bg-white',
                  )}
                >
                  <input
                    type="checkbox"
                    checked={isSelected}
                    onChange={() => togglePlaylistEntry(entry.url)}
                    className="size-4 shrink-0 accent-[#ff4f3b]"
                  />
                  <div className="relative flex h-10 w-14 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-[#20242d] text-white">
                    {entry.thumbnail ? (
                      <img
                        src={entry.thumbnail}
                        alt=""
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        className="absolute inset-0 h-full w-full object-cover"
                        onError={(event) => {
                          event.currentTarget.style.display = 'none';
                        }}
                      />
                    ) : (
                      <ListVideoIcon className="size-4" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[11px] font-semibold text-[#373b45]">{entry.title || entry.url}</p>
                    <p className="mt-1 flex items-center gap-1.5 text-[9px] text-[#9a9da6]">
                      <span className="truncate">{entry.channel || playlist.channel || 'Canal desconhecido'}</span>
                      {entry.durationSeconds > 0 && (
                        <>
                          <span className="text-[#cfd1d7]">·</span>
                          <span>{formatClock(entry.durationSeconds)}</span>
                        </>
                      )}
                    </p>
                  </div>
                </label>
              );
            })}
          </div>
        </CardContent>
      </Card>
    </>
  );
}
