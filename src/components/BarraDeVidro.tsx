import { useEffect, useId, useRef, useState } from 'react';
import { ligarToqueDeVidro } from '../utils/toqueDeVidro';
import { LiquidGlass } from './LiquidGlass';

/**
 * Vidro líquido das barras fixas (menu e barra de baixo).
 * Elas ficam paradas enquanto a página corre por trás, então o fundo muda a cada quadro.
 * Aqui quem entorta a página é o próprio navegador, na placa de vídeo: um mapa diz, para cada
 * ponto da borda, de onde puxar a imagem de trás. Nada roda em JavaScript durante a rolagem.
 *
 * O Safari (todo navegador de iPhone) não aceita esse filtro no fundo. Lá o motor em WebGL
 * entorta a página quando a rolagem para, e durante o movimento fica o vidro em CSS.
 */

/** largura da borda que entorta e quanto ela puxa, em px */
const BEZEL = 24;
const PULL = 64;

/** Mapa de deslocamento de um retângulo arredondado: vermelho = horizontal, verde = vertical. */
function bendMap(w: number, h: number, radius: number): string | null {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const image = ctx.createImageData(w, h);
  const r = Math.min(radius, h / 2, w / 2);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const px = x + 0.5 - w / 2;
      const py = y + 0.5 - h / 2;
      const qx = Math.abs(px) - (w / 2 - r);
      const qy = Math.abs(py) - (h / 2 - r);
      // distância até a borda e a direção que aponta para fora
      let nx = 0;
      let ny = 0;
      let inside: number;
      if (qx > 0 && qy > 0) {
        const len = Math.hypot(qx, qy) || 1;
        nx = qx / len;
        ny = qy / len;
        inside = r - len;
      } else if (qx > qy) {
        nx = 1;
        inside = r - qx;
      } else {
        ny = 1;
        inside = r - qy;
      }
      const t = Math.min(1, Math.max(0, 1 - inside / BEZEL));
      const bend = t * t; // forte na borda, some para dentro
      const i = (y * w + x) * 4;
      image.data[i] = 128 - Math.sign(px) * nx * bend * 127;
      image.data[i + 1] = 128 - Math.sign(py) * ny * bend * 127;
      image.data[i + 2] = 128;
      image.data[i + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
  return canvas.toDataURL('image/png');
}

/** Só os navegadores Chromium (Chrome, Edge, Samsung, Opera) aplicam um filtro SVG ao fundo. */
export const canBendBackdrop = () => {
  if (typeof navigator === 'undefined') return false;
  const brands = (navigator as Navigator & { userAgentData?: { brands: { brand: string }[] } }).userAgentData?.brands;
  return Boolean(brands?.some((b) => b.brand === 'Chromium'));
};

/** `leve`: sem o motor em WebGL no iPhone; fica o vidro em CSS (telas de trabalho, com muita coisa atrás). */
export function BarraDeVidro({ leve = false }: { leve?: boolean }) {
  const ref = useRef<HTMLSpanElement>(null);
  const id = `vidro${useId().replace(/[^\w-]/g, '')}`;
  const [bends] = useState(canBendBackdrop);
  const [map, setMap] = useState<{ w: number; h: number; href: string } | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let timer = 0;
    if (!canBendBackdrop()) {
      if (leve) return;
      const rest = () => {
        window.clearTimeout(timer);
        delete el.dataset.parada;
        timer = window.setTimeout(() => {
          // o motor usa uma foto da página: sobre algo que se mexe, fica o vidro em CSS, ao vivo
          const bar = el.getBoundingClientRect();
          const alive = [...document.querySelectorAll('.hero, .vitrine, .bicho')].some((node) => {
            const box = node.getBoundingClientRect();
            return box.top < bar.bottom && box.bottom > bar.top;
          });
          if (alive) return;
          el.dataset.parada = 'imagem'; // o motor desenha, ainda invisível
          timer = window.setTimeout(() => (el.dataset.parada = 'visivel'), 120);
        }, 220);
      };
      rest();
      window.addEventListener('scroll', rest, { passive: true });
      return () => {
        window.removeEventListener('scroll', rest);
        window.clearTimeout(timer);
      };
    }
    const measure = () => {
      const w = Math.round(el.offsetWidth);
      const h = Math.round(el.offsetHeight);
      if (!w || !h) return;
      const href = bendMap(w, h, parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0);
      if (href) setMap({ w, h, href });
    };
    const observer = new ResizeObserver(() => {
      window.clearTimeout(timer);
      timer = window.setTimeout(measure, 80);
    });
    observer.observe(el);
    return () => {
      observer.disconnect();
      window.clearTimeout(timer);
    };
  }, [leve]);

  useEffect(() => {
    const bar = ref.current?.parentElement;
    return bar ? ligarToqueDeVidro(bar) : undefined;
  }, []);

  return (
    <span
      ref={ref}
      className="barra-vidro"
      aria-hidden="true"
      data-entorta={bends || undefined}
      style={map ? { backdropFilter: `url(#${id}) saturate(1.6)` } : undefined}
    >
      {!bends && !leve && (
        <span className="barra-vidro__motor" data-glass-host="">
          <LiquidGlass kind="lamina" />
        </span>
      )}
      <span className="barra-vidro__tom" />
      {map && (
        <svg width="0" height="0" style={{ position: 'absolute' }}>
          <filter
            id={id}
            x="0"
            y="0"
            width={map.w}
            height={map.h}
            filterUnits="userSpaceOnUse"
            primitiveUnits="userSpaceOnUse"
            colorInterpolationFilters="sRGB"
          >
            <feImage href={map.href} x="0" y="0" width={map.w} height={map.h} preserveAspectRatio="none" result="mapa" />
            <feGaussianBlur in="SourceGraphic" stdDeviation="1.6" result="fosco" />
            <feDisplacementMap in="fosco" in2="mapa" scale={PULL} xChannelSelector="R" yChannelSelector="G" />
          </filter>
        </svg>
      )}
    </span>
  );
}
