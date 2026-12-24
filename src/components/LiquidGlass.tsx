import { Component, lazy, Suspense, useEffect, useState, type ReactNode } from 'react';
import type { GlassLayerProps, GlassOptics } from '../vendor/liquid-glass/glass-layer';

/**
 * Vidro líquido de verdade (refração em WebGL2) nas peças flutuantes da loja.
 * Motor: Liquid Glass UI, de Bilal Abdullah Gürşen — MIT (src/vendor/liquid-glass/LICENSE).
 * Os arquivos do motor são cópias fiéis: ajuste a aparência só por aqui.
 *
 * Uso: PRIMEIRO filho de um elemento marcado com `data-glass-host`.
 * O elemento mantém o vidro em CSS até o primeiro quadro do WebGL, e para sempre
 * se o aparelho não tiver WebGL2 ou se o arquivo não carregar.
 */
const GlassLayer = lazy(() =>
  import('../vendor/liquid-glass/glass-layer').then((m) => ({ default: m.GlassLayer }))
);

const NIGHT = '#0a1122';

/** barra: menu, dock e avisos (texto por cima); botao: pílulas e botões; lente: selos sobre fotos */
const PRESETS = {
  barra: {
    tint: 0.36,
    blur: 6,
    swell: false,
    optics: {
      tintColor: NIGHT,
      saturation: 1.6,
      refraction: 1.25,
      borderColor: '#cfeaff',
      borderAlpha: 0.22,
      mirror: 0.6,
    },
  },
  botao: {
    tint: 0.36,
    blur: 1.5,
    optics: { tintColor: NIGHT, saturation: 1.35, borderColor: '#8fd8ff', borderAlpha: 0.3 },
  },
  lente: {
    tint: 0.3,
    blur: 1,
    pull: false,
    optics: { tintColor: NIGHT, saturation: 1.2, borderColor: '#ffffff', borderAlpha: 0.25 },
  },
} satisfies Record<string, Omit<GlassLayerProps, 'optics'> & { optics: GlassOptics }>;

/** O vidro é enfeite: se o arquivo falhar ao baixar, a loja segue sem ele. */
class Quiet extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

let pageSettled = false;

/** Espera a página abrir e o navegador ficar livre antes de baixar o motor. */
function usePageSettled() {
  const [settled, setSettled] = useState(pageSettled);
  useEffect(() => {
    if (settled) return;
    let idle = 0;
    let timer = 0;
    const done = () => {
      pageSettled = true;
      setSettled(true);
    };
    const wait = () => {
      if (typeof window.requestIdleCallback === 'function') {
        idle = window.requestIdleCallback(done, { timeout: 2500 });
      } else {
        timer = window.setTimeout(done, 600);
      }
    };
    if (document.readyState === 'complete') wait();
    else window.addEventListener('load', wait, { once: true });
    return () => {
      window.removeEventListener('load', wait);
      window.clearTimeout(timer);
      if (idle) window.cancelIdleCallback(idle);
    };
  }, [settled]);
  return settled;
}

/**
 * Peça fixa na tela (menu, avisos) refaz a refração a cada quadro da rolagem. No PC sobra
 * folga; no celular isso derrubava a rolagem para menos da metade dos quadros, então lá as
 * peças fixas ficam com o vidro em CSS e só as que rolam com a página usam o motor.
 */
const canBendWhileScrolling = () =>
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(min-width: 960px) and (hover: hover)').matches;

export function LiquidGlass({ kind = 'botao' }: { kind?: keyof typeof PRESETS }) {
  const settled = usePageSettled();
  if (!settled || (kind === 'barra' && !canBendWhileScrolling())) return null;
  return (
    <Quiet>
      <Suspense fallback={null}>
        <GlassLayer surface="liquid" {...PRESETS[kind]} />
      </Suspense>
    </Quiet>
  );
}
