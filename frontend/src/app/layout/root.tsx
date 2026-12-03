import { NavLink, Outlet, useLocation } from 'react-router';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  CircleHelpIcon,
  DownloadIcon,
  HistoryIcon,
  ListVideoIcon,
  MoreHorizontalIcon,
  SettingsIcon,
  SparklesIcon,
} from 'lucide-react';

import { useApp } from '@/app/providers/app-provider';
import { Button, buttonVariants } from '@/components/ui/button';
import { Toaster } from '@/components/ui/toast';
import { notify } from '@/lib/toast';
import { cn } from '@/lib/utils';

import logoOnDark from '@/assets/sparrow-mark-white.png';
import logoOnLight from '@/assets/sparrow-mark.png';

const navItems = [
  { to: '/', label: 'Baixar vídeo', icon: DownloadIcon, end: true },
  { to: '/queue', label: 'Fila de downloads', icon: ListVideoIcon, end: false },
  { to: '/history', label: 'Histórico', icon: HistoryIcon, end: false },
  { to: '/settings', label: 'Preferências', icon: SettingsIcon, end: false },
] as const;

export function RootLayout() {
  const { ready, backendOnline, queueCount } = useApp();
  const location = useLocation();
  const reduceMotion = useReducedMotion();

  const activeItem = navItems.find((item) =>
    item.end ? location.pathname === item.to : location.pathname.startsWith(item.to),
  );
  const sectionLabel = activeItem?.label ?? 'Baixar vídeo';

  return (
    <Toaster>
      <main className="min-h-dvh bg-[#e9ecf2] p-3 text-[#181b24] sm:p-5 lg:p-7">
        <section className="app-shell mx-auto flex min-h-[calc(100dvh-24px)] max-w-[1440px] overflow-hidden rounded-[22px] border border-white/70 bg-[#f8f9fb] shadow-[0_24px_70px_rgba(32,39,55,0.16)] sm:min-h-[calc(100dvh-40px)] lg:min-h-[calc(100dvh-56px)]">
          <aside className="hidden w-[238px] shrink-0 flex-col bg-[#15171e] px-4 py-5 text-white md:flex">
            <div className="flex h-11 items-center gap-3 px-2">
              <img src={logoOnDark} alt="" className="h-10 w-10 shrink-0 object-contain" />
              <div>
                <div className="text-[15px] font-semibold tracking-tight">Sparrow</div>
                <div className="text-[10px] uppercase tracking-[.15em] text-white/35">Video studio</div>
              </div>
            </div>

            <nav className="mt-10 space-y-1.5">
              <p className="mb-3 px-3 text-[10px] font-semibold uppercase tracking-[.16em] text-white/30">Menu</p>
              {navItems.map((item) => {
                const active = activeItem?.to === item.to;
                const showQueueBadge = item.to === '/queue' && queueCount > 0;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    className={cn(
                      buttonVariants({ variant: 'ghost' }),
                      'group h-auto w-full justify-start gap-3 rounded-xl px-3 py-3 text-left text-[13px] font-normal text-white/50 transition hover:bg-white/[.05] hover:text-white/80',
                      active && 'bg-white/[.09] font-medium text-white hover:bg-white/[.09] hover:text-white',
                    )}
                  >
                    <span data-queue-target={item.to === '/queue' ? '' : undefined} className="inline-flex shrink-0">
                      <item.icon className={cn('size-[18px]', active && 'text-[#ff5a45]')} />
                    </span>
                    {item.label}
                    <span className="ml-auto flex items-center gap-2">
                      {showQueueBadge && (
                        <motion.span
                          key={queueCount}
                          initial={false}
                          animate={reduceMotion ? undefined : { scale: [1, 1.2, 1] }}
                          transition={reduceMotion ? undefined : { delay: 0.5, duration: 0.35, times: [0, 0.5, 1] }}
                          className="flex h-5 min-w-5 items-center justify-center rounded-full bg-[#ff5a45] px-1.5 text-[9px] font-semibold leading-none text-white"
                          aria-label={`${queueCount} itens na fila`}
                        >
                          {queueCount > 99 ? '99+' : queueCount}
                        </motion.span>
                      )}
                      {active && !showQueueBadge && <span className="h-1.5 w-1.5 rounded-full bg-[#ff5a45]" />}
                    </span>
                  </NavLink>
                );
              })}
            </nav>

            <div className="mt-auto">
              <div className="mb-4 rounded-2xl border border-white/[.07] bg-white/[.04] p-4">
                <div className="mb-3 flex h-8 w-8 items-center justify-center rounded-lg bg-[#ff5a45]/15 text-[#ff715f]">
                  <SparklesIcon className="size-[17px]" />
                </div>
                <p className="text-xs font-medium text-white/85">Downloads ilimitados</p>
                <p className="mt-1.5 text-[10px] leading-relaxed text-white/35">Baixe vídeos e converta o áudio com alta qualidade.</p>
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
                <img src={logoOnLight} alt="" className="h-9 w-9 shrink-0 object-contain" />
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
                  <span className={cn('h-1.5 w-1.5 rounded-full bg-[#35b979]', !ready && 'bg-[#a0a3ab]', ready && !backendOnline && 'bg-[#e5a249]')} />
                  {!ready ? 'Conectando...' : backendOnline ? 'Sistema online' : 'Backend offline'}
                </div>

                <div className="flex items-center gap-1 md:hidden">
                  {navItems.map((item) => {
                    const active = activeItem?.to === item.to;
                    const showQueueBadge = item.to === '/queue' && queueCount > 0;
                    return (
                      <NavLink
                        key={item.to}
                        to={item.to}
                        end={item.end}
                        aria-label={showQueueBadge ? `${item.label} (${queueCount})` : item.label}
                        className={cn(
                          buttonVariants({ variant: 'ghost', size: 'icon-sm' }),
                          'relative text-[#777b87]',
                          active && 'bg-[#f0f1f4] text-[#20232b]',
                        )}
                      >
                        <span data-queue-target={item.to === '/queue' ? '' : undefined} className="inline-flex">
                          <item.icon />
                        </span>
                        {showQueueBadge && (
                          <motion.span
                            key={queueCount}
                            initial={false}
                            animate={reduceMotion ? undefined : { scale: [1, 1.25, 1] }}
                            transition={reduceMotion ? undefined : { delay: 0.5, duration: 0.3, times: [0, 0.5, 1] }}
                            className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#ff5a45] px-1 text-[8px] font-semibold leading-none text-white"
                          >
                            {queueCount > 99 ? '99+' : queueCount}
                          </motion.span>
                        )}
                      </NavLink>
                    );
                  })}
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
                <AnimatePresence mode="wait" initial={false}>
                  <motion.div
                    key={location.pathname}
                    initial={reduceMotion ? false : { opacity: 0, y: 8 }}
                    animate={reduceMotion ? undefined : { opacity: 1, y: 0 }}
                    exit={reduceMotion ? undefined : { opacity: 0, y: -8 }}
                    transition={reduceMotion ? undefined : { duration: 0.18, ease: 'easeOut' }}
                  >
                    <Outlet />
                  </motion.div>
                </AnimatePresence>
              </div>
            </div>
          </div>
        </section>
      </main>
    </Toaster>
  );
}
