import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Box, Check, ShoppingBag } from 'lucide-react';
import { hapticTap, spawnGlassRipple } from '../hooks/useAndroidUX';
import type { FilamentColor, Product, ProductStage } from '../types';
import { formatBRL, getPixPrice } from '../utils/format';
import { isStoreOpen } from '../utils/launch';
import { loadGsap } from '../utils/motion';
import { Bicho } from './Bicho';
import type { BichoHandle } from './Bicho';
import { LiquidGlass } from './LiquidGlass';

type StagedProduct = Product & { stage: ProductStage };

interface VitrineProps {
  products: Product[];
  onOpen: (product: Product) => void;
  onQuickAdd: (product: Product, color: FilamentColor) => void;
}

const LAYERS = 8;

/**
 * Vitrine: um bichinho por vez, no palco da cor dele. A troca de cor é impressa em camadas,
 * indo e voltando como o bico da impressora.
 */
export function Vitrine({ products, onOpen, onQuickAdd }: VitrineProps) {
  const staged = products.filter((p): p is StagedProduct => Boolean(p.stage));
  const [index, setIndex] = useState(0);
  const [added, setAdded] = useState(false);
  const sectionRef = useRef<HTMLElement>(null);
  const bichoRef = useRef<BichoHandle>(null);
  const shownRef = useRef(0);
  const swipeRef = useRef<{ x: number; y: number } | null>(null);
  const product = staged[index];

  // Deixa o GSAP pronto antes do primeiro toque, sem disputar com o carregamento da página.
  useEffect(() => {
    const t = window.setTimeout(loadGsap, 1500);
    return () => window.clearTimeout(t);
  }, []);

  useLayoutEffect(() => {
    const section = sectionRef.current;
    if (!section || !product) return;
    const from = staged[shownRef.current].stage;
    const direction = index >= shownRef.current ? 1 : -1;
    if (shownRef.current === index) return;
    shownRef.current = index;
    const to = product.stage;

    let cancelled = false;
    let revert: (() => void) | undefined;
    section.style.setProperty('--palco-fundo', from.background);
    const settle = () => section.style.setProperty('--palco-fundo', to.background);

    loadGsap().then((gsap) => {
      if (cancelled) return;
      if (!gsap) return settle();
      const layers = section.querySelectorAll('.vitrine__camada');
      const glass = section.querySelectorAll('[data-glass-host]');
      const ctx = gsap.context(() => {
        gsap
          .timeline({
            defaults: { ease: 'power3.out' },
            // o vidro acompanha a cor que está sendo impressa atrás dele
            onUpdate: () => glass.forEach((el) => el.dispatchEvent(new Event('glass-measure'))),
            onComplete: () => {
              gsap.set(['.vitrine__palavra', '.vitrine__bicho', '[data-vitrine-texto]'], { clearProps: 'transform,opacity' });
              glass.forEach((el) => el.dispatchEvent(new Event('glass-measure')));
            },
          })
          .set(layers, {
            backgroundColor: to.background,
            transformOrigin: (i: number) => (i % 2 ? '100% 50%' : '0% 50%'),
          })
          .fromTo(
            layers,
            { scaleX: 0 },
            { scaleX: 1, duration: 0.42, ease: 'power2.inOut', stagger: { each: 0.045, from: 'end' } },
            0
          )
          .add(() => {
            settle();
            gsap.set(layers, { clearProps: 'all' });
          })
          .fromTo('.vitrine__palavra', { yPercent: 40, opacity: 0 }, { yPercent: 0, opacity: 1, duration: 0.6 }, 0.22)
          .fromTo(
            '.vitrine__bicho',
            { x: 160 * direction, rotation: 24 * direction, opacity: 0 },
            { x: 0, rotation: 0, opacity: 1, duration: 0.7, ease: 'back.out(1.5)' },
            0.18
          )
          .fromTo('[data-vitrine-texto]', { y: 18, opacity: 0 }, { y: 0, opacity: 1, duration: 0.45, stagger: 0.05 }, 0.3)
          .add(() => bichoRef.current?.wag(1.2), 0.55);
      }, section);
      revert = () => ctx.revert();
    });

    return () => {
      cancelled = true;
      revert?.();
      settle();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index]);

  if (!product) return null;
  const { stage } = product;
  const size = product.sizes[0]?.label.match(/\(([^)]+)\)/)?.[1];

  function show(next: number) {
    const target = (next + staged.length) % staged.length;
    if (target === index) {
      bichoRef.current?.wag(1.3);
      return;
    }
    hapticTap(10);
    setAdded(false);
    setIndex(target);
  }

  function handleAdd(e: React.MouseEvent<HTMLButtonElement>) {
    spawnGlassRipple(e);
    hapticTap([12, 24, 14]);
    onQuickAdd(product, product.colors[0]);
    bichoRef.current?.wag(1.5);
    if (!isStoreOpen()) return; // antes da inauguração o site só avisa a data
    setAdded(true);
    window.setTimeout(() => setAdded(false), 1100);
  }

  return (
    <section
      id="lancamento"
      ref={sectionRef}
      className="vitrine"
      data-bicho-area=""
      aria-label="Vitrine de chaveiros articulados"
      style={
        {
          '--palco-fundo': stage.background,
          '--palco-tinta': stage.ink,
          '--palco-inverso': stage.inverse,
          '--palco-palavra': stage.wordColor,
          '--palco-letras': stage.wordEm,
        } as React.CSSProperties
      }
      onTouchStart={(e) => {
        swipeRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
      }}
      onTouchEnd={(e) => {
        const start = swipeRef.current;
        swipeRef.current = null;
        if (!start) return;
        const dx = e.changedTouches[0].clientX - start.x;
        const dy = e.changedTouches[0].clientY - start.y;
        if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.6) show(index + (dx < 0 ? 1 : -1));
      }}
    >
      <div className="vitrine__fundo" aria-hidden="true">
        {Array.from({ length: LAYERS }, (_, i) => (
          <span key={i} className="vitrine__camada" />
        ))}
        <span className="vitrine__palavra">{stage.word}</span>
      </div>

      <div className="container vitrine__grade">
        <div className="vitrine__info">
          <h2 className="vitrine__nome" data-vitrine-texto="">
            {product.name}
          </h2>
          <p className="vitrine__desc" data-vitrine-texto="">
            {product.subtitle}
          </p>
        </div>

        <button
          type="button"
          className="vitrine__bicho"
          onClick={() => {
            hapticTap(10);
            onOpen(product);
          }}
          aria-label={`Abrir detalhes de ${product.name}`}
        >
          <Bicho key={product.id} ref={bichoRef} stage={stage} name={product.name} />
        </button>

        {size && (
          <span data-glass-host="" className="vitrine__etiqueta vitrine__etiqueta--a" data-vitrine-texto=""><LiquidGlass kind="palco" />
            Tamanho: {size}
          </span>
        )}
        <span data-glass-host="" className="vitrine__etiqueta vitrine__etiqueta--b" data-vitrine-texto=""><LiquidGlass kind="palco" />
          Mexe de verdade
        </span>

        <div className="vitrine__compra">
          <p className="vitrine__preco" data-vitrine-texto="">
            <strong>{formatBRL(product.price)}</strong>
            <span>{formatBRL(getPixPrice(product.price))} no Pix</span>
          </p>
          <div className="vitrine__acoes" data-vitrine-texto="">
            <button data-glass-host="" type="button" className="vitrine__btn vitrine__btn--cheio ripple-host" onClick={handleAdd}><LiquidGlass kind="cor" />
              {added ? <Check size={18} /> : <ShoppingBag size={18} />}
              {added ? 'Na sacola' : 'Quero na sacola'}
            </button>
            <button data-glass-host=""
              type="button"
              className="vitrine__btn ripple-host"
              onClick={(e) => {
                spawnGlassRipple(e);
                hapticTap(8);
                onOpen(product);
              }}
            ><LiquidGlass kind="palco" />
              <Box size={18} />
              {product.model3d ? 'Ver em 3D' : 'Ver detalhes'}
            </button>
          </div>
        </div>

        <div data-glass-host="" className="vitrine__escolha" role="group" aria-label="Escolha o bichinho"><LiquidGlass kind="palco" />
          {staged.map((p, i) => (
            <button
              key={p.id}
              type="button"
              className="vitrine__mini"
              style={{ backgroundColor: p.stage.background }}
              aria-label={p.name}
              aria-pressed={i === index}
              onClick={() => show(i)}
            >
              <img src={p.stage.cutout} alt="" draggable={false} decoding="async" style={{ objectPosition: p.stage.face, transformOrigin: p.stage.face }} />
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
