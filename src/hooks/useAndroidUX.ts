import { useEffect, useRef, useState } from 'react';
import type React from 'react';

/**
 * Bloqueia gestos e atalhos de zoom (pinça, duplo toque, Ctrl+scroll e Ctrl+ / - / 0)
 * no celular e no PC, mantendo a rolagem normal.
 */
export function installZoomLock() {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  const w = window as Window & { __nex3dZoomLocked?: boolean };
  if (w.__nex3dZoomLocked) return;
  w.__nex3dZoomLocked = true;

  // Bloqueia Ctrl/Cmd + scroll e pinça no trackpad (PC/Mac)
  window.addEventListener(
    'wheel',
    (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
      }
    },
    { passive: false }
  );

  // Bloqueia atalhos Ctrl/Cmd + (+, -, =, 0)
  window.addEventListener('keydown', (e: KeyboardEvent) => {
    if (!(e.ctrlKey || e.metaKey)) return;
    if (
      e.key === '+' ||
      e.key === '-' ||
      e.key === '=' ||
      e.key === '_' ||
      e.key === '0' ||
      e.code === 'NumpadAdd' ||
      e.code === 'NumpadSubtract' ||
      e.code === 'Numpad0'
    ) {
      e.preventDefault();
    }
  });

  // Bloqueia gesturestart/change/end (WebKit/Safari)
  const blockGesture = (e: Event) => e.preventDefault();
  document.addEventListener('gesturestart', blockGesture, { passive: false });
  document.addEventListener('gesturechange', blockGesture, { passive: false });
  document.addEventListener('gestureend', blockGesture, { passive: false });

  // Bloqueia pinça multi-toque (mobile)
  document.addEventListener(
    'touchmove',
    (e: TouchEvent) => {
      if (e.touches.length > 1) {
        e.preventDefault();
      }
    },
    { passive: false }
  );

  // Bloqueia duplo toque para zoom (preservando toques rápidos em controles interativos)
  let lastTouchEnd = 0;
  document.addEventListener(
    'touchend',
    (e: TouchEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && target.closest('button, a, input, select, textarea, label')) {
        lastTouchEnd = Date.now();
        return;
      }
      const now = Date.now();
      if (now - lastTouchEnd <= 300) {
        e.preventDefault();
      }
      lastTouchEnd = now;
    },
    { passive: false }
  );
}

/**
 * Feedback háptico nativo em dispositivos Android (ignorado silenciosamente onde não suportado).
 */
export function hapticTap(pattern: number | number[] = 10) {
  try {
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      const ua = (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation;
      if (ua && !ua.hasBeenActive) return;
      navigator.vibrate(pattern);
    }
  } catch {
    // silencioso
  }
}

/**
 * Cria um efeito tátil Liquid Glass Ripple a partir do ponto exato do toque/clique.
 */
export function spawnGlassRipple(e: React.MouseEvent<HTMLElement>) {
  const el = e.currentTarget;
  const rect = el.getBoundingClientRect();
  const size = Math.max(rect.width, rect.height) * 1.45;
  const x = e.clientX - rect.left - size / 2;
  const y = e.clientY - rect.top - size / 2;

  const ripple = document.createElement('span');
  ripple.className = 'glass-ripple';
  ripple.style.width = `${size}px`;
  ripple.style.height = `${size}px`;
  ripple.style.left = `${x}px`;
  ripple.style.top = `${y}px`;
  el.appendChild(ripple);
  window.setTimeout(() => ripple.remove(), 620);
}

/**
 * Gesto nativo Android: arrastar para baixo na alça/cabeçalho de um Bottom Sheet para fechá-lo.
 */
export function useSwipeDownToClose(onClose: () => void) {
  const startYRef = useRef<number | null>(null);
  const [dragY, setDragY] = useState(0);
  const [dragging, setDragging] = useState(false);

  const handlers = {
    onTouchStart(e: React.TouchEvent) {
      if (e.touches.length !== 1) return;
      startYRef.current = e.touches[0].clientY;
      setDragging(true);
    },
    onTouchMove(e: React.TouchEvent) {
      if (startYRef.current === null) return;
      const delta = e.touches[0].clientY - startYRef.current;
      if (delta > 0) {
        setDragY(Math.min(delta, 320));
      }
    },
    onTouchEnd() {
      if (dragY > 85) {
        hapticTap(12);
        onClose();
      }
      startYRef.current = null;
      setDragging(false);
      setDragY(0);
    },
  };

  const dragStyle: React.CSSProperties | undefined =
    dragY > 0
      ? {
          transform: `translate3d(0, ${dragY}px, 0)`,
          transition: dragging ? 'none' : undefined,
        }
      : undefined;

  return { handlers, dragStyle, isDragging: dragging };
}

/**
 * Observa todos os elementos [data-reveal] para animações fluidas ao rolar no Android e PC.
 */
export function useGlobalScrollReveal(dependencyKey?: string) {
  useEffect(() => {
    const elements = Array.from(document.querySelectorAll<HTMLElement>('[data-reveal]'));
    if (elements.length === 0) return;

    if (typeof IntersectionObserver === 'undefined') {
      elements.forEach((el) => el.setAttribute('data-revealed', 'true'));
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.setAttribute('data-revealed', 'true');
            observer.unobserve(entry.target);
          }
        }
      },
      { threshold: 0.08, rootMargin: '0px 0px -30px 0px' }
    );

    elements.forEach((el) => {
      if (el.getAttribute('data-revealed') !== 'true') {
        observer.observe(el);
      }
    });

    return () => observer.disconnect();
  }, [dependencyKey]);
}

/**
 * Progresso de leitura da página (0 a 100) para a barra luminosa do header Liquid Glass.
 */
export function useScrollProgress() {
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    let ticking = false;
    const update = () => {
      const scrollTop = window.scrollY;
      const docHeight = document.documentElement.scrollHeight - window.innerHeight;
      setProgress(docHeight > 0 ? Math.min(100, Math.max(0, (scrollTop / docHeight) * 100)) : 0);
      ticking = false;
    };

    const onScroll = () => {
      if (!ticking) {
        ticking = true;
        requestAnimationFrame(update);
      }
    };

    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return progress;
}
