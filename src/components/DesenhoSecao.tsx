import { Suspense, useEffect, useRef, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { hapticTap } from '../hooks/useAndroidUX';
import type { Product } from '../types';
import type { Bichinho } from './DesenhoTecnico';
import { LiquidGlass } from './LiquidGlass';
import { enfeite } from '../utils/preguica';

// O desenho (linhas e animação) só é baixado quando a seção está chegando.
const DesenhoTecnico = enfeite(() => import('./DesenhoTecnico').then((m) => m.default));

const BICHOS: { id: string; bicho: Bichinho; nome: string }[] = [
  { id: 'chaveiro-guaxinim-preto', bicho: 'guaxinim', nome: 'Guaxinim' },
  { id: 'chaveiro-gatinho-dourado', bicho: 'gatinho', nome: 'Gatinho' },
  { id: 'chaveiro-cachorrinho-branco', bicho: 'cachorrinho', nome: 'Cachorrinho' },
  { id: 'chaveiro-foca-branca', bicho: 'foca', nome: 'Foca' },
];

export function DesenhoSecao({ products, onOpenProduct }: { products: Product[]; onOpenProduct: (p: Product) => void }) {
  const folha = useRef<HTMLDivElement>(null);
  const [perto, setPerto] = useState(false);
  const [pronta, setPronta] = useState(false);
  const [atual, setAtual] = useState(0);
  const [emPe, setEmPe] = useState(() => window.matchMedia('(max-width: 819px)').matches);

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 819px)');
    const onChange = () => setEmPe(mq.matches);
    mq.addEventListener('change', onChange);
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) return;
        setPerto(true);
        io.disconnect();
      },
      { rootMargin: '700px 0px' }
    );
    if (folha.current) io.observe(folha.current);
    return () => {
      mq.removeEventListener('change', onChange);
      io.disconnect();
    };
  }, []);

  const lista = BICHOS.flatMap((b) => {
    const product = products.find((p) => p.id === b.id);
    return product ? [{ ...b, product }] : [];
  });
  const escolhido = lista[atual];
  if (!escolhido) return null;
  const { product } = escolhido;
  const tamanho = product.sizes[0];
  const medidas = (tamanho.dimensions.match(/[\d.,]+/g) ?? []).map((n) => Number(n.replace(',', '.')));

  return (
    <section className="section desenho">
      <div className="container">
        <div className="desenho__topo">
          <h2 className="section-heading" data-reveal="">
            Por dentro do chaveiro
          </h2>
          <div className="desenho__troca" role="group" aria-label="Escolher o chaveiro do desenho">
            {lista.map((b, i) => (
              <button
                key={b.id}
                type="button"
                data-glass-host=""
                className="desenho__opcao"
                aria-pressed={i === atual}
                onClick={() => {
                  if (i === atual) return;
                  hapticTap(8);
                  setPronta(false);
                  setAtual(i);
                }}
              >
                <LiquidGlass kind="botao" />
                {i === atual && <i className="desenho__marca" aria-hidden="true" />}
                <span>{b.nome}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="desenho__folha" ref={folha}>
          <div className="desenho__papel">
            {perto && (
              <Suspense fallback={null}>
                <DesenhoTecnico key={`${escolhido.bicho}-${emPe}`} bicho={escolhido.bicho} medidas={medidas} emPe={emPe} onPronta={() => setPronta(true)} />
              </Suspense>
            )}
          </div>
          <div className="desenho__selo" data-pronta={pronta || undefined}>
            <p className="desenho__nome">{escolhido.nome}</p>
            <dl>
              <div>
                <dt>Camada</dt>
                <dd>{product.layerHeight.replace('.', ',').replace('mm', ' mm')}</dd>
              </div>
              <div>
                <dt>Peso</dt>
                <dd>{tamanho.weightGrams} g</dd>
              </div>
            </dl>
            <button
              type="button"
              className="desenho__ver"
              onClick={() => {
                hapticTap(8);
                onOpenProduct(product);
              }}
            >
              Ver este chaveiro
              <ArrowRight size={16} strokeWidth={2.4} />
            </button>
            <p className="desenho__nota">Medidas em milímetros. Desenho sem escala.</p>
          </div>
        </div>
      </div>
    </section>
  );
}
