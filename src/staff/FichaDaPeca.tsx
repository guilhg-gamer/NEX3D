import { Suspense, useEffect, useState } from 'react';
import { PRODUCTS } from '../data/products';
import type { Bichinho } from '../components/DesenhoTecnico';
import { enfeite } from '../utils/preguica';

/**
 * Folha técnica da peça para quem produz: o mesmo desenho que se desenha sozinho na loja,
 * com as medidas, a camada, o peso e o tempo de impressão do cadastro (data/products.ts).
 */
const DesenhoTecnico = enfeite(() => import('../components/DesenhoTecnico').then((m) => m.default));

const PECAS: { sku: string; bicho: Bichinho; nome: string }[] = [
  { sku: 'NX-CHV-001', bicho: 'guaxinim', nome: 'Guaxinim' },
  { sku: 'NX-CHV-002', bicho: 'gatinho', nome: 'Gatinho' },
  { sku: 'NX-CHV-003', bicho: 'cachorrinho', nome: 'Cachorrinho' },
  { sku: 'NX-CHV-004', bicho: 'foca', nome: 'Foca' },
];

/** O código do pedido pode vir com complementos depois do código do produto. */
const pecaDe = (sku: string) => PECAS.find((p) => sku.startsWith(p.sku));
export const temFicha = (sku: string) => Boolean(sku && pecaDe(sku));

const tempo = (horas: number) => {
  const min = Math.round(horas * 60);
  return min < 60 ? `${min} min` : `${Math.floor(min / 60)} h${min % 60 ? ` ${min % 60} min` : ''}`;
};

function Folha({ sku }: { sku: string }) {
  const [pronta, setPronta] = useState(false);
  const [emPe, setEmPe] = useState(() => window.matchMedia('(max-width: 819px)').matches);
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 819px)');
    const onChange = () => setEmPe(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const peca = pecaDe(sku);
  const produto = peca && PRODUCTS.find((p) => p.sku === peca.sku);
  if (!peca || !produto) return null;
  const tamanho = produto.sizes[0];
  const medidas = (tamanho.dimensions.match(/[\d.,]+/g) ?? []).map((n) => Number(n.replace(',', '.')));
  const linhas = [
    ['Camada', produto.layerHeight.replace('.', ',').replace('mm', ' mm')],
    ['Peso', `${tamanho.weightGrams} g`],
    ['Impressão', tempo(produto.printTimeHours)],
    ['Material', produto.material],
  ];
  return (
    <div className="desenho__folha">
      <div className="desenho__papel">
        <Suspense fallback={null}>
          <DesenhoTecnico key={String(emPe)} bicho={peca.bicho} medidas={medidas} emPe={emPe} onPronta={() => setPronta(true)} />
        </Suspense>
      </div>
      <div className="desenho__selo" data-pronta={pronta || undefined}>
        <p className="desenho__nome">{peca.nome}</p>
        <dl>
          {linhas.map(([nome, valor]) => (
            <div key={nome}>
              <dt>{nome}</dt>
              <dd>{valor}</dd>
            </div>
          ))}
        </dl>
        <p className="desenho__nota">{peca.sku} · medidas em milímetros, sem escala.</p>
      </div>
    </div>
  );
}

/** `sku` fixo: a peça de um pedido. Sem `sku`: todas as peças, com botões para trocar. */
export function FichaDaPeca({ sku }: { sku?: string }) {
  const [atual, setAtual] = useState(PECAS[0].sku);
  if (sku) return <Folha sku={sku} />;
  return (
    <>
      <div className="sx-seg sx-ficha-troca" role="group" aria-label="Escolher a peça do desenho">
        {PECAS.map((p) => (
          <button key={p.sku} type="button" className={atual === p.sku ? 'is-active' : ''} aria-pressed={atual === p.sku} onClick={() => setAtual(p.sku)}>
            {p.nome}
          </button>
        ))}
      </div>
      <Folha key={atual} sku={atual} />
    </>
  );
}
