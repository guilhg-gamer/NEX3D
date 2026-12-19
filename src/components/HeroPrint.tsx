import { useEffect, useRef, useState } from 'react';

const MARK = '/assets/brand/nex3d-mark-hero.webp';
const maskStyle = { maskImage: `url(${MARK})`, WebkitMaskImage: `url(${MARK})` };

/** precisa bater com --print-start / --print-dur / steps(40) do hero.css */
const PRINT_START = 700;
const PRINT_DUR = 3600;
const LAYERS = 40;

/**
 * Abertura: uma impressora 3D desenhada em 2D (vista de frente) imprimindo o símbolo
 * NEX3D camada por camada — a mesa sobe a peça, o cabeçote vai e volta depositando
 * filamento e a camada recém-feita brilha quente. Tudo CSS (transform/clip-path);
 * o JS só conta a porcentagem e pausa as animações contínuas fora da tela.
 * Puramente decorativo (aria-hidden).
 */
export function HeroPrint() {
  const stageRef = useRef<HTMLDivElement>(null);
  const [pct, setPct] = useState(0);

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

    // contador acompanhando as 40 camadas (sem animação: já mostra 100%)
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setPct(100);
      return () => io?.disconnect();
    }
    const t0 = performance.now();
    let timer = 0;
    const tick = () => {
      const done = Math.floor(((performance.now() - t0 - PRINT_START) / PRINT_DUR) * LAYERS);
      const layer = Math.max(0, Math.min(LAYERS, done));
      setPct(Math.round((layer / LAYERS) * 100));
      if (layer < LAYERS) timer = window.setTimeout(tick, PRINT_DUR / LAYERS);
    };
    timer = window.setTimeout(tick, PRINT_START);

    return () => {
      io?.disconnect();
      window.clearTimeout(timer);
    };
  }, []);

  const finished = pct >= 100;

  return (
    <div className="hero-stage" ref={stageRef} aria-hidden="true">
      <div className="hero-stage__glow" />

      <div className="printer">
        {/* estrutura */}
        <span className="printer__rail printer__rail--l" />
        <span className="printer__rail printer__rail--r" />
        <span className="printer__top">
          <span className="printer__spool" />
        </span>
        <span className="printer__base">
          <span className="printer__screen" />
          <span className="printer__led" />
        </span>
        <span className="printer__bed" />

        {/* a peça sendo impressa */}
        <div className="printer__print">
          <div className="printer__part">
            <img
              className="printer__mark"
              src={MARK}
              alt=""
              width={720}
              height={435}
              decoding="async"
              fetchPriority="high"
              draggable={false}
            />
            <span className="printer__layers" style={maskStyle} />
            <span className="printer__shine" style={maskStyle} />
          </div>

          {/* camada quente: faixa clara recortada no formato do símbolo */}
          <div className="printer__hot" style={maskStyle}>
            <div className="printer__z">
              <span className="printer__hotline" />
            </div>
          </div>

          {/* eixo Z: o pórtico sobe uma camada por vez; o cabeçote corre no eixo X */}
          <div className="printer__z printer__z--gantry">
            <span className="printer__gantry" />
            <span className="printer__sweep">
              <span className="printer__head">
                <span className="printer__fan" />
                <span className="printer__heater" />
                <span className="printer__nozzle" />
              </span>
            </span>
          </div>
        </div>

        <div className={`printer-status ${finished ? 'printer-status--done' : ''}`}>
          <span className="printer-status__dot" />
          <span className="printer-status__text">{finished ? 'Impresso' : `Imprimindo ${pct}%`}</span>
          <span className="printer-status__bar">
            <span style={{ transform: `scaleX(${pct / 100})` }} />
          </span>
        </div>
      </div>
    </div>
  );
}
