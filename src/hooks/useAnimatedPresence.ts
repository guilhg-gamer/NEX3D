import { useEffect, useRef, useState } from 'react';

/**
 * Mantém um modal, drawer, bottom sheet ou toast montado durante sua transição de saída,
 * garantindo abertura e fechamento 100% suaves sem cortes bruscos.
 */
export function useAnimatedPresence(open: boolean, exitDurationMs = 360) {
  const [rendered, setRendered] = useState(open);
  const [phase, setPhase] = useState<'entering' | 'open' | 'closing'>(
    open ? 'open' : 'closing'
  );

  useEffect(() => {
    if (open) {
      setRendered(true);
      setPhase('entering');
      let raf2 = 0;
      const raf1 = requestAnimationFrame(() => {
        raf2 = requestAnimationFrame(() => {
          setPhase('open');
        });
      });
      return () => {
        cancelAnimationFrame(raf1);
        cancelAnimationFrame(raf2);
      };
    } else if (rendered) {
      setPhase('closing');
      const timer = window.setTimeout(() => {
        setRendered(false);
      }, exitDurationMs);
      return () => window.clearTimeout(timer);
    }
  }, [open, rendered, exitDurationMs]);

  return { rendered, isOpen: phase === 'open', phase };
}

/**
 * Retorna `true` por alguns milissegundos sempre que um valor numérico aumenta
 * (ex: contador da sacola), disparando um pulse tátil suave.
 */
export function usePulseOnChange(value: number, durationMs = 520) {
  const [pulsing, setPulsing] = useState(false);
  const prevRef = useRef(value);

  useEffect(() => {
    if (value !== prevRef.current) {
      prevRef.current = value;
      setPulsing(true);
      const timer = window.setTimeout(() => setPulsing(false), durationMs);
      return () => window.clearTimeout(timer);
    }
  }, [value, durationMs]);

  return pulsing;
}
