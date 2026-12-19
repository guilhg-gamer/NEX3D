import type { ReactNode } from 'react';
import { ArrowLeft, Layers3, Palette, Truck } from 'lucide-react';

interface CatalogPageProps {
  /** total de peças da loja */
  total: number;
  /** peças visíveis com os filtros atuais */
  shown: number;
  onBack: () => void;
  /** filtros + grade (o mesmo bloco do catálogo da home) */
  children: ReactNode;
}

/** Página só com o catálogo da loja (/catalogo). */
export function CatalogPage({ total, shown, onBack, children }: CatalogPageProps) {
  return (
    <main className="catalog-page" id="topo">
      <section className="catalog-page__head">
        <div className="container">
          <nav className="catalog-page__crumbs" aria-label="Você está em">
            <a
              href="/"
              onClick={(e) => {
                if (e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey) return;
                e.preventDefault();
                onBack();
              }}
            >
              <ArrowLeft size={15} strokeWidth={2.4} />
              Início
            </a>
            <span aria-hidden="true">/</span>
            <span aria-current="page">Catálogo</span>
          </nav>

          <div className="catalog-page__title-row">
            <div>
              <span className="mono-eyebrow">
                <span className="mono-eyebrow-dot" />
                COLEÇÃO COMPLETA NEX3D
              </span>
              <h1 className="catalog-page__title">
                Catálogo <em>da loja.</em>
              </h1>
              <p className="catalog-page__subtitle">
                Todas as peças prontas para imprimir na cor que você escolher. Filtre por categoria
                ou material e toque em uma peça para ver a ficha completa.
              </p>
            </div>

            <div className="catalog-page__count" aria-live="polite">
              <strong>{shown}</strong>
              <span>{shown === total ? 'peças na coleção' : `de ${total} peças`}</span>
            </div>
          </div>

          <ul className="catalog-page__perks" aria-label="Vantagens">
            <li>
              <Palette size={15} /> Cor à sua escolha
            </li>
            <li>
              <Layers3 size={15} /> Impressa camada por camada
            </li>
            <li>
              <Truck size={15} /> Entrega em São Luís
            </li>
          </ul>
        </div>
      </section>

      <section id="catalogo" className="section catalog-page__body">
        <div className="container">{children}</div>
      </section>
    </main>
  );
}
