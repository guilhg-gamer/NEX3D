import { useEffect, type MouseEvent } from 'react';
import { ArrowLeft } from 'lucide-react';
import { LEGAL_DOCS } from '../data/legal';
import { LEGAL_UPDATED_AT, type LegalRoute } from '../data/legalRoutes';
import { STORE_CONFIG } from '../data/storeConfig';

interface LegalPageProps {
  route: LegalRoute;
  onNavigate: (route: LegalRoute | '/') => void;
}

/** Páginas legais: /privacidade, /termos, /cookies e /trocas. */
export function LegalPage({ route, onNavigate }: LegalPageProps) {
  const doc = LEGAL_DOCS.find((d) => d.route === route) ?? LEGAL_DOCS[0];
  const { company } = STORE_CONFIG;

  useEffect(() => {
    const previous = document.title;
    document.title = `${doc.title} | ${STORE_CONFIG.brandName}`;
    return () => {
      document.title = previous;
    };
  }, [doc.title]);

  // clique normal troca de página sem recarregar; Ctrl/⌘+clique segue o link de verdade
  const go = (to: LegalRoute | '/') => (e: MouseEvent<HTMLAnchorElement>) => {
    if (e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey) return;
    e.preventDefault();
    onNavigate(to);
  };

  const identity: [string, string][] = [
    ['Loja', `${STORE_CONFIG.brandName} · ${STORE_CONFIG.cityShort}`],
    ['Nome empresarial', company.legalName],
    ['CNPJ ou CPF', company.taxId],
    ['Endereço', company.address],
    ['E-mail', STORE_CONFIG.email],
    ['Instagram', STORE_CONFIG.instagramHandle],
  ];
  const identityMissing = !company.legalName || !company.taxId || !company.address;

  return (
    <main className="catalog-page legal-page" id="topo">
      <div className="container legal-page__container">
        <nav className="catalog-page__crumbs" aria-label="Você está em">
          <a href="/" onClick={go('/')}>
            <ArrowLeft size={15} strokeWidth={2.4} aria-hidden="true" />
            Início
          </a>
          <span aria-hidden="true">/</span>
          <span aria-current="page">{doc.label}</span>
        </nav>

        <h1 className="legal-page__title">{doc.title}</h1>
        <p className="legal-page__updated">Atualizada em {LEGAL_UPDATED_AT}</p>
        <p className="legal-page__intro">{doc.intro}</p>

        {doc.sections.map((section) => (
          <section key={section.title} className="legal-page__section">
            <h2>{section.title}</h2>
            {section.table && (
              <dl className="legal-page__records">
                {section.table.rows.map((row) => (
                  <div key={row[0]}>
                    <dt>{row[0]}</dt>
                    {row.slice(1).map((cell, i) => (
                      <dd key={cell}>
                        <strong>{section.table?.head[i + 1]}:</strong> {cell}
                      </dd>
                    ))}
                  </div>
                ))}
              </dl>
            )}
            {section.paragraphs?.map((p) => <p key={p}>{p}</p>)}
            {section.items && (
              <ul>
                {section.items.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            )}
          </section>
        ))}

        <section className="legal-page__section legal-page__identity">
          <h2>Quem somos</h2>
          <dl>
            {identity
              .filter(([, value]) => value)
              .map(([label, value]) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
          </dl>
          {identityMissing && (
            <p>Os dados cadastrais completos da loja ainda estão sendo incluídos nesta página.</p>
          )}
        </section>

        <nav className="legal-page__others" aria-label="Outras páginas legais">
          {LEGAL_DOCS.filter((d) => d.route !== doc.route).map((d) => (
            <a key={d.route} href={d.route} onClick={go(d.route)}>
              {d.label}
            </a>
          ))}
        </nav>
      </div>
    </main>
  );
}
