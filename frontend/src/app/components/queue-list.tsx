import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { DownloadIcon } from 'lucide-react';

import { DownloadActions } from '@/app/components/download-actions';
import { useApp } from '@/app/providers/app-provider';
import { Card } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { qualityLabel, statusInfo } from '@/lib/download';
import { cn } from '@/lib/utils';

export function QueueList() {
  const { queueItems, formats } = useApp();
  const reduceMotion = useReducedMotion();

  if (queueItems.length === 0) return null;

  return (
    <div className="space-y-2.5">
      <AnimatePresence>
        {queueItems.map((item) => {
          const paused = item.status === 'paused';
          const queued = item.status === 'queued';
          const processing = item.status === 'processing';
          const errored = item.status === 'error';
          const status = statusInfo(item.status);
          const progressIndicatorClass = paused
            ? '[&_[data-slot=progress-indicator]]:bg-[#e5a249]'
            : processing
              ? '[&_[data-slot=progress-indicator]]:bg-[#8b5cf6]'
              : errored
                ? '[&_[data-slot=progress-indicator]]:bg-[#e5484d]'
                : queued
                  ? '[&_[data-slot=progress-indicator]]:bg-[#c8cad1]'
                  : '[&_[data-slot=progress-indicator]]:bg-[#ff4f3b]';
          const statusText = errored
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
            <motion.div
              key={item.id}
              layout={!reduceMotion}
              initial={reduceMotion ? false : { opacity: 0, y: 12, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={reduceMotion ? undefined : { opacity: 0, x: 24, scale: 0.98 }}
              transition={
                reduceMotion
                  ? undefined
                  : {
                      layout: { type: 'spring', stiffness: 420, damping: 34 },
                      opacity: { duration: 0.2 },
                      y: { duration: 0.2 },
                      x: { duration: 0.2 },
                      scale: { duration: 0.2 },
                    }
              }
            >
              <Card className="gap-0 rounded-[14px] border-[#e3e5e9] bg-white p-4 ring-0 shadow-[0_5px_18px_rgba(31,38,53,.035)]">
                <div className="flex items-center gap-3.5">
                  <div className="relative flex h-11 w-16 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-[#20242d] text-white">
                    <div className="absolute right-0 top-0 h-8 w-8 rounded-full bg-[#ff4f3b]/25 blur-lg" />
                    <DownloadIcon className="size-[17px]" />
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
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
