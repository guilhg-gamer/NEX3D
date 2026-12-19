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

  // Bloqueia Ctrl/Cmd + scroll e pinça no trackpad (apenas PC/Mac — não trava rolagem no celular)
  const isFinePointer =
    typeof window.matchMedia === 'function' && window.matchMedia('(pointer: fine)').matches;
  if (isFinePointer) {
    window.addEventListener(
      'wheel',
      (e: WheelEvent) => {
        if ((e.target as HTMLElement | null)?.closest('.viewer3d')) return;
        if (e.ctrlKey || e.metaKey) {
          e.preventDefault();
        }
      },
      { passive: false }
    );
  }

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

  // No celular, touch-action: pan-x pan-y já bloqueia pinça e duplo toque direto na GPU.
  // Para manter a rolagem com 1 dedo 100% nativa (sem travar no JS), só ativamos o listener
  // não-passivo de touchmove enquanto houver 2+ dedos simultâneos na tela.
  const blockPinchMove = (e: TouchEvent) => {
    if ((e.target as HTMLElement | null)?.closest('.viewer3d')) return;
    if (e.touches.length > 1) {
      e.preventDefault();
    }
  };
  let pinchListenerActive = false;
  document.addEventListener(
    'touchstart',
    (e: TouchEvent) => {
      if ((e.target as HTMLElement | null)?.closest('.viewer3d')) return;
      if (e.touches.length > 1 && !pinchListenerActive) {
        pinchListenerActive = true;
        document.addEventListener('touchmove', blockPinchMove, { passive: false });
      }
    },
    { passive: true }
  );
  const releasePinch = (e: TouchEvent) => {
    if (e.touches.length <= 1 && pinchListenerActive) {
      pinchListenerActive = false;
      document.removeEventListener('touchmove', blockPinchMove);
    }
  };
  document.addEventListener('touchend', releasePinch, { passive: true });
  document.addEventListener('touchcancel', releasePinch, { passive: true });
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
 * Atualiza a barra de progresso de leitura diretamente via transform: scaleX()
 * (sem re-render React e sem reflow durante a rolagem — 60fps no celular).
 */
export function useScrollProgressBar() {
  const barRef = useRef<HTMLSpanElement | null>(null);

  useEffect(() => {
    let ticking = false;
    let docHeight = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);

    const measure = () => {
      docHeight = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
    };

    const update = () => {
      const el = barRef.current;
      if (el) {
        const ratio = docHeight > 0 ? Math.min(1, Math.max(0, window.scrollY / docHeight)) : 0;
        el.style.transform = `scaleX(${ratio})`;
      }
      ticking = false;
    };

    const onScroll = () => {
      if (!ticking) {
        ticking = true;
        requestAnimationFrame(update);
      }
    };

    const onResize = () => {
      measure();
      onScroll();
    };

    measure();
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onResize, { passive: true });

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(onResize);
      ro.observe(document.documentElement);
    }

    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onResize);
      ro?.disconnect();
    };
  }, []);

  return barRef;
}
