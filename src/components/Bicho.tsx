import { useEffect, useImperativeHandle, useRef } from 'react';
import type { ReactNode, Ref } from 'react';
import type { ProductStage } from '../types';
import { loadGsap, watchInView } from '../utils/motion';

/**
 * Bichinho articulado: a mesma foto recortada nas juntas de verdade da peça.
 * Cada parte fica dentro da anterior, então girar uma junta leva o resto do rabo junto,
 * como no chaveiro impresso.
 */
type Point = [number, number];
interface Part {
  /** recorte e eixo em pixels da foto original (800 × 800) */
  clip: Point[];
  pivot: Point;
}

// Recorte salvo em public/images/bichos: 400 × 720, começando em (200, 50) da foto original.
const pct = ([x, y]: Point) => `${((x - 200) / 4).toFixed(2)}% ${((y - 50) / 7.2).toFixed(2)}%`;
const band = (l0: number, r0: number, l1: number, r1: number): Point[] => [
  [200, l0],
  [600, r0],
  [600, r1],
  [200, l1],
];

// Guaxinim e gatinho saem do mesmo modelo: as juntas são as mesmas.
const LONG_TAIL: Part[] = [
  { clip: band(50, 50, 253, 253), pivot: [398, 252] },
  { clip: band(248, 248, 326, 326), pivot: [398, 252] },
  { clip: band(321, 321, 371, 371), pivot: [398, 326] },
  { clip: band(366, 366, 404, 432), pivot: [396, 371] },
  { clip: band(399, 427, 427, 507), pivot: [393, 418] },
  { clip: band(422, 502, 456, 572), pivot: [384, 463] },
  { clip: band(451, 567, 501, 605), pivot: [372, 506] },
  { clip: band(496, 600, 552, 632), pivot: [360, 543] },
  { clip: [[200, 547], [400, 587], [400, 628], [200, 628]], pivot: [350, 583] },
  { clip: [[200, 623], [400, 623], [400, 596], [600, 636], [600, 770], [200, 770]], pivot: [347, 628] },
];

const PARTS: Record<ProductStage['rig'], Part[]> = {
  'rabo-longo': LONG_TAIL,
  pendurado: [
    { clip: band(50, 50, 322, 322), pivot: [398, 86] },
    { clip: band(317, 317, 548, 548), pivot: [398, 322] },
    { clip: band(543, 543, 637, 637), pivot: [398, 546] },
    { clip: band(633, 633, 770, 770), pivot: [402, 634] },
  ],
  foca: [
    { clip: band(50, 50, 280, 280), pivot: [398, 278] },
    { clip: band(275, 275, 400, 400), pivot: [398, 278] },
    { clip: band(395, 395, 528, 528), pivot: [398, 398] },
    { clip: band(524, 524, 770, 770), pivot: [449, 522] },
  ],
};

export interface BichoHandle {
  /** balança as juntas em onda, da cabeça para a argola */
  wag: (strength?: number) => void;
}

interface BichoProps {
  stage: ProductStage;
  name: string;
  ref?: Ref<BichoHandle>;
}

export function Bicho({ stage, name, ref }: BichoProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const tweens = useRef<{ pause: () => void; resume: () => void }[]>([]);
  const parts = PARTS[stage.rig];
  // Só o cachorrinho pende da argola: nele a primeira parte também balança.
  const first = stage.rig === 'pendurado' ? 0 : 1;
  const degrees = 26 / parts.length;

  function joints(): HTMLElement[] {
    return Array.from(rootRef.current?.querySelectorAll<HTMLElement>('.bicho__parte') ?? []).slice(first);
  }

  async function wag(strength = 1) {
    const gsap = await loadGsap();
    if (!gsap) return;
    const a = degrees * strength;
    tweens.current = joints().map((el, i) =>
      gsap.to(el, {
        keyframes: { rotation: [a, -a * 0.8, a * 0.45, -a * 0.2, 0], easeEach: 'sine.inOut' },
        duration: 2,
        delay: i * 0.05,
        overwrite: true,
      })
    );
  }

  useImperativeHandle(ref, () => ({ wag }));

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    let timer = 0;
    let frame = 0;

    // Balança ao aparecer e, de vez em quando, enquanto está na tela. Fora dela, nada roda.
    const stopWatching = watchInView(root, (visible) => {
      window.clearInterval(timer);
      if (!visible) return;
      wag(1);
      timer = window.setInterval(() => {
        if (!document.hidden) wag(0.6);
      }, 5200);
    });

    // Celular: enquanto a página rola, a peça congela e a placa de vídeo fica só com a rolagem.
    let still = 0;
    const onScroll = () => {
      tweens.current.forEach((t) => t.pause());
      window.clearTimeout(still);
      still = window.setTimeout(() => tweens.current.forEach((t) => t.resume()), 140);
    };
    const touch = window.matchMedia('(pointer: coarse)').matches;
    if (touch) window.addEventListener('scroll', onScroll, { passive: true });

    // PC: o rabo acompanha o mouse, com atraso crescente em cada junta.
    const area = root.closest<HTMLElement>('[data-bicho-area]');
    const fine = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    const onMove = (e: PointerEvent) => {
      window.clearInterval(timer);
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(async () => {
        const gsap = await loadGsap();
        const x = (e.clientX / window.innerWidth) * 2 - 1;
        joints().forEach((el, i) => {
          gsap?.to(el, { rotation: -x * degrees * 1.15, duration: 0.5 + i * 0.09, ease: 'power2.out', overwrite: true });
        });
      });
    };
    const onLeave = () => wag(0.8);
    if (area && fine) {
      area.addEventListener('pointermove', onMove, { passive: true });
      area.addEventListener('pointerleave', onLeave);
    }

    return () => {
      stopWatching();
      window.clearTimeout(still);
      window.removeEventListener('scroll', onScroll);
      window.clearInterval(timer);
      cancelAnimationFrame(frame);
      area?.removeEventListener('pointermove', onMove);
      area?.removeEventListener('pointerleave', onLeave);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage.cutout]);

  function render(index: number): ReactNode {
    if (index >= parts.length) return null;
    const { clip, pivot } = parts[index];
    return (
      <span className="bicho__parte" style={{ transformOrigin: pct(pivot) }}>
        {render(index + 1)}
        <img
          src={stage.cutout}
          alt=""
          draggable={false}
          decoding="async"
          style={{ clipPath: `polygon(${clip.map(pct).join(', ')})` }}
        />
      </span>
    );
  }

  return (
    <div className="bicho" data-glass-skip="" ref={rootRef} role="img" aria-label={name}>
      {render(0)}
    </div>
  );
}
