import { useEffect, useRef } from 'react';

const MARK = '/assets/brand/nex3d-mark-hero.webp';
const maskStyle = { maskImage: `url(${MARK})`, WebkitMaskImage: `url(${MARK})` };

/**
 * Abertura: só o símbolo NEX3D sendo impresso e a ponta da impressora (o bico)
 * fazendo — ela vai e volta depositando filamento, sobe uma camada por vez e a camada
 * recém-feita brilha quente. Tudo CSS (transform/clip-path); o JS só pausa o que
 * continua animando quando a abertura sai da tela. Puramente decorativo (aria-hidden).
 */
export function HeroPrint() {
  const stageRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    if (typeof IntersectionObserver === 'undefined') {
      stage.dataset.inview = 'true';
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        stage.dataset.inview = entries[entries.length - 1].isIntersecting ? 'true' : 'false';
      },
      { rootMargin: '60px 0px' }
    );
    io.observe(stage);
    return () => io.disconnect();
  }, []);

  return (
    <div className="hero-stage" ref={stageRef} aria-hidden="true">
      <div className="hero-stage__glow" />

      <div className="printer">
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

          {/* a ponta da impressora: sobe uma camada por vez e corre de um lado ao outro */}
          <div className="printer__z printer__z--gantry">
            <span className="printer__sweep">
              <span className="printer__head">
                <span className="printer__heater" />
                <span className="printer__nozzle" />
              </span>
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
