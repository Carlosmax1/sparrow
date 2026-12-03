import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { FileVideoIcon } from 'lucide-react';

type Flight = {
  id: number;
  from: DOMRect;
  to: DOMRect;
};

type QueueFlightContextValue = {
  flyToQueue: (sourceRect?: DOMRect | null) => void;
};

const QueueFlightContext = createContext<QueueFlightContextValue | null>(null);
const ICON_SIZE = 38;

export function QueueFlightProvider({ children }: { children: ReactNode }) {
  const [flights, setFlights] = useState<Flight[]>([]);
  const reduceMotion = useReducedMotion();
  const nextId = useRef(0);

  const flyToQueue = useCallback(
    (sourceRect?: DOMRect | null) => {
      if (reduceMotion || !sourceRect) return;

      const target = Array.from(document.querySelectorAll<HTMLElement>('[data-queue-target]')).find((element) => {
        const rect = element.getBoundingClientRect();
        return rect.width > 0 && rect.height > 0;
      });
      if (!target) return;

      const id = nextId.current++;
      const to = target.getBoundingClientRect();
      setFlights((current) => [...current, { id, from: sourceRect, to }]);
    },
    [reduceMotion],
  );

  const value = useMemo(() => ({ flyToQueue }), [flyToQueue]);

  const removeFlight = useCallback((id: number) => {
    setFlights((current) => current.filter((flight) => flight.id !== id));
  }, []);

  return (
    <QueueFlightContext.Provider value={value}>
      {children}
      <AnimatePresence>
        {flights.map((flight) => (
          <FlyingFile key={flight.id} flight={flight} onDone={() => removeFlight(flight.id)} />
        ))}
      </AnimatePresence>
    </QueueFlightContext.Provider>
  );
}

export function useQueueFlight() {
  const context = useContext(QueueFlightContext);
  if (!context) {
    throw new Error('useQueueFlight deve ser usado dentro de QueueFlightProvider');
  }
  return context;
}

function FlyingFile({ flight, onDone }: { flight: Flight; onDone: () => void }) {
  const fromX = flight.from.left + flight.from.width / 2 - ICON_SIZE / 2;
  const fromY = flight.from.top + flight.from.height / 2 - ICON_SIZE / 2;
  const toX = flight.to.left + flight.to.width / 2 - ICON_SIZE / 2;
  const toY = flight.to.top + flight.to.height / 2 - ICON_SIZE / 2;
  const midX = (fromX + toX) / 2;
  const midY = Math.max(24, Math.min(fromY, toY) - 90);

  return (
    <motion.div
      className="pointer-events-none fixed left-0 top-0 z-[100] flex size-[38px] items-center justify-center rounded-xl bg-[#20242d] text-white shadow-[0_14px_35px_rgba(21,23,30,.35)] ring-1 ring-white/15"
      initial={{ x: fromX, y: fromY, scale: 0.6, opacity: 1, rotate: 0 }}
      animate={{
        x: [fromX, midX, toX],
        y: [fromY, midY, toY],
        scale: [0.6, 1.15, 0.28],
        opacity: [1, 1, 0],
        rotate: [0, -10, 0],
      }}
      exit={{ opacity: 0, scale: 0.2 }}
      transition={{
        duration: 0.75,
        times: [0, 0.55, 1],
        ease: [0.22, 1, 0.36, 1],
      }}
      onAnimationComplete={onDone}
    >
      <span className="absolute inset-0 rounded-xl bg-[#ff4f3b]/30 blur-md" />
      <FileVideoIcon className="relative size-4" />
    </motion.div>
  );
}
