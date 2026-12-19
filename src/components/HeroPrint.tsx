import { useEffect, useRef } from 'react';

const MARK = '/assets/brand/nex3d-mark-hero.webp';

/**
 * Abertura: o símbolo da NEX3D sendo impresso em 3D, camada por camada, numa mesa de
 * impressão de luz. Tudo em CSS (transform/clip-path, roda na GPU); o JS só
 *  - inclina o palco seguindo o mouse (apenas PC com mouse) e
 *  - pausa as animações contínuas quando a abertura sai da tela.
 * Puramente decorativo (aria-hidden).
 */
export function HeroPrint() {
  const stageRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;

    let io: IntersectionObserver | undefined;
    if (typeof IntersectionObserver !== 'undefined') {
      io = new IntersectionObserver(
        (entries) => {
          stage.dataset.inview = entries[entries.length - 1].isIntersecting ? 'true' : 'false';
        },
        { rootMargin: '60px 0px' }
      );
      io.observe(stage);
    } else {
      stage.dataset.inview = 'true';
    }

    const fine = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!fine || calm) return () => io?.disconnect();

    // inclinação suave atrás do mouse (lerp num rAF que dorme quando chega no alvo)
    let tx = 0, ty = 0, x = 0, y = 0, raf = 0;
    const tick = () => {
      x += (tx - x) * 0.08;
      y += (ty - y) * 0.08;
      stage.style.setProperty('--tilt-x', `${(-y * 9).toFixed(2)}deg`);
      stage.style.setProperty('--tilt-y', `${(x * 14).toFixed(2)}deg`);
      stage.style.setProperty('--glare-x', `${(50 + x * 40).toFixed(1)}%`);
      raf = Math.abs(tx - x) + Math.abs(ty - y) > 0.002 ? requestAnimationFrame(tick) : 0;
    };
    const onMove = (e: PointerEvent) => {
      tx = Math.max(-1, Math.min(1, (e.clientX / window.innerWidth) * 2 - 1));
      ty = Math.max(-1, Math.min(1, (e.clientY / window.innerHeight) * 2 - 1));
      if (!raf) raf = requestAnimationFrame(tick);
    };
    const onLeave = () => {
      tx = 0;
      ty = 0;
      if (!raf) raf = requestAnimationFrame(tick);
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    document.documentElement.addEventListener('pointerleave', onLeave);
    return () => {
      io?.disconnect();
      cancelAnimationFrame(raf);
      window.removeEventListener('pointermove', onMove);
      document.documentElement.removeEventListener('pointerleave', onLeave);
    };
  }, []);

  return (
    <div className="hero-stage" ref={stageRef} aria-hidden="true">
      <div className="hero-stage__floor" />
      <div className="hero-stage__tilt">
        <div className="hero-plate">
          <span className="hero-plate__ring hero-plate__ring--1" />
          <span className="hero-plate__ring hero-plate__ring--2" />
          <span className="hero-plate__ring hero-plate__ring--3" />
          <span className="hero-plate__pulse" />
        </div>

        <div className="hero-print">
          <div className="hero-print__float">
            <div className="hero-print__body">
              <img
                className="hero-print__mark"
                src={MARK}
                alt=""
                width={720}
                height={435}
                decoding="async"
                fetchPriority="high"
                draggable={false}
              />
              <span className="hero-print__layers" style={{ maskImage: `url(${MARK})`, WebkitMaskImage: `url(${MARK})` }} />
              <span className="hero-print__glare" style={{ maskImage: `url(${MARK})`, WebkitMaskImage: `url(${MARK})` }} />
            </div>
            <div className="hero-print__head">
              <span className="hero-print__laser" />
              <span className="hero-print__sweep">
                <span className="hero-print__nozzle" />
              </span>
            </div>
          </div>
        </div>

        <span className="hero-spark hero-spark--1" />
        <span className="hero-spark hero-spark--2" />
        <span className="hero-spark hero-spark--3" />
        <span className="hero-spark hero-spark--4" />
        <span className="hero-spark hero-spark--5" />
      </div>
    </div>
  );
}
