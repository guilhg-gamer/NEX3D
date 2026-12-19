import { useEffect, useRef } from 'react';

const MARK = '/assets/brand/nex3d-mark-hero.webp';

// O mapa de transparência da própria marca define o percurso do bico.
// Nos espaços vazios ele viaja mais rápido e interrompe a extrusão.
function sliceMark(image: HTMLImageElement) {
  const sample = document.createElement('canvas');
  const w = sample.width = 240;
  const h = sample.height = 144;
  const ctx = sample.getContext('2d');
  if (!ctx) return [];
  ctx.drawImage(image, 0, 0, w, h);
  const pixels = ctx.getImageData(0, 0, w, h).data;
  const paths = [];
  const rows = 18;
  for (let row = 0; row < rows; row++) {
    const top = h - (row + 1) * h / rows;
    const ink = new Uint8Array(w);
    for (let x = 0; x < w; x++) {
      for (let y = top; y < top + h / rows; y++) {
        if (pixels[(y * w + x) * 4 + 3] > 40) {
          ink[x] = 1;
          break;
        }
      }
    }
    const left = Math.max(0, ink.indexOf(1) - 1);
    const right = Math.min(w, ink.lastIndexOf(1) + 2);
    const points = [];
    const reverse = row % 2 === 1;
    for (let i = left; i <= right; i++) {
      const x = reverse ? right - i + left : i;
      const point = { x: x * 100 / w, hot: Boolean(ink[x]) };
      points.push(point);
      if (point.hot) points.push(point);
    }
    paths.push({ points, reverse, top: top * 100 / h, bottom: (top + h / rows) * 100 / h });
  }
  return paths;
}

export function HeroPrint() {
  const stageRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const stage = stageRef.current;
    const image = stage?.querySelector<HTMLImageElement>('.hero-print__mark');
    const body = stage?.querySelector<HTMLElement>('.hero-print__body');
    const rail = stage?.querySelector<HTMLElement>('.hero-print__head');
    const carriage = stage?.querySelector<HTMLElement>('.hero-print__sweep');
    if (!stage || !image || !body || !rail || !carriage) return;
    const reduce = matchMedia('(prefers-reduced-motion: reduce)');
    let stopped = false, frame = 0;
    let visible = false, elapsed = -180, last = 0;
    let run: FrameRequestCallback | undefined;
    // Retoma exatamente na camada em que parou ao voltar à abertura.
    const sync = () => {
      cancelAnimationFrame(frame);
      last = 0;
      if (run && !stopped && visible && !document.hidden) frame = requestAnimationFrame(run);
    };
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      stage.dataset.inview = String(visible);
      sync();
    }, { rootMargin: '60px 0px' });
    observer.observe(stage);
    document.addEventListener('visibilitychange', sync);
    const finish = () => {
      stopped = true;
      cancelAnimationFrame(frame);
      body.style.removeProperty('clip-path');
      stage.dataset.print = 'done';
    };
    if (reduce.matches) finish();
    reduce.addEventListener('change', finish);

    image.decode().then(() => {
      if (stopped) return;
      const paths = sliceMark(image);
      if (!paths.length) return finish();
      const duration = 5800;
      let lastPoint: { x: number } | undefined;
      let lastY = -1;
      run = (now) => {
        if (last) elapsed += now - last;
        last = now;
        const progress = Math.max(0, elapsed / duration);
        if (progress >= 1) return finish();
        const step = progress * paths.length;
        const row = Math.floor(step);
        const path = paths[row];
        const phase = step - row;
        const u = Math.min(1, phase / 0.85);
        const ease = u - Math.sin(2 * Math.PI * u) * 0.08;
        const point = path.points[Math.round(ease * (path.points.length - 1))];
        const next = paths[row + 1];
        const lift = next ? Math.max(0, (phase - 0.85) / 0.15) : 0;
        const x = point.x + ((next?.points[0].x ?? point.x) - point.x) * lift;
        const y = path.top + ((next?.top ?? path.top) - path.top) * lift;
        const a = path.reverse ? path.bottom : path.top;
        const b = path.reverse ? path.top : path.bottom;
        if (point !== lastPoint) {
          body.style.clipPath = `polygon(0 ${a}%, ${point.x}% ${a}%, ${point.x}% ${b}%, 100% ${b}%, 100% 100%, 0 100%)`;
          lastPoint = point;
        }
        if (lastY !== y) {
          rail.style.transform = `translateY(${y - 100}%)`;
          lastY = y;
        }
        carriage.style.transform = `translateX(${x}%)`;
        const hot = point.hot && !lift ? 'true' : 'false';
        if (carriage.dataset.hot !== hot) carriage.dataset.hot = hot;
        if (run) frame = requestAnimationFrame(run);
      };
      stage.dataset.print = 'active';
      sync();
    }).catch(finish);

    return () => {
      stopped = true;
      cancelAnimationFrame(frame);
      observer.disconnect();
      document.removeEventListener('visibilitychange', sync);
      reduce.removeEventListener('change', finish);
    };
  }, []);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;

    const fine = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!fine || calm) return;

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
      if (stage.dataset.inview === 'false') return;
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
            <img className="hero-print__guide" src={MARK} alt="" draggable={false} />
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
              <span className="hero-print__sweep">
                <svg className="hero-print__tool" viewBox="0 0 80 98" fill="none">
                  <defs>
                    <linearGradient id="metal" x2="1" y2=".3">
                      <stop stopColor="#b9daff"/><stop offset=".16" stopColor="#51657e"/>
                      <stop offset=".55" stopColor="#1a2b41"/><stop offset=".9" stopColor="#0b1420"/>
                      <stop offset="1" stopColor="#83a5c2"/>
                    </linearGradient>
                    <linearGradient id="brass">
                      <stop stopColor="#915329"/><stop offset=".35" stopColor="#fff2ae"/>
                      <stop offset=".7" stopColor="#ed9c3c"/><stop offset="1" stopColor="#814522"/>
                    </linearGradient>
                  </defs>
                  <path d="M40 15V0" stroke="#41dcff" strokeWidth="4"/>
                  <rect x="28" y="7" width="24" height="13" rx="3" fill="url(#metal)"/>
                  <path d="M27 64H53V81L42 95H38L27 81Z" fill="url(#brass)"/>
                  <rect x="19" y="65" width="42" height="12" rx="3" fill="url(#metal)"/>
                  <rect x="5" y="15" width="70" height="53" rx="10" fill="url(#metal)" stroke="#7894af"/>
                  <rect x="10" y="19" width="60" height="44" rx="7" fill="#101c2b"/>
                  <circle cx="40" cy="41" r="18" stroke="#486784" strokeWidth="2" fill="#070d15"/>
                  <g stroke="#627489" strokeWidth="4">
                    {[0,45,90,135].map(angle=><path key={angle} transform={`rotate(${angle} 40 41)`} d="M40 26V56"/>)}
                  </g>
                  <circle cx="40" cy="41" r="7" fill="#15263b" stroke="#8ccfff"/>
                  <path d="M16 26V56M64 26V56" stroke="#30ceff" strokeWidth="3"/>
                </svg>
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
