import { MATERIAL_SPECS } from '../data/products';

const PROCESS_STEPS = [
  { num: '01', title: 'Design ou .STL', desc: 'Peça autoral NEX3D ou arquivo enviado por você.' },
  { num: '02', title: 'Fatiamento Pro', desc: 'Orientação estrutural e calibração de fluxo.' },
  { num: '03', title: 'Impressão 24h', desc: 'Fazenda fechada com controle térmico ativo.' },
  { num: '04', title: 'Inspeção & Envio', desc: 'Revisão dimensional e caixa anti-impacto.' },
];

export function MaterialsAndLab() {
  return (
    <section id="materiais" className="section">
      <div className="container">
        <div className="lab-banner liquid-glass-card" data-reveal="">
          <div className="lab-banner__media">
            <img
              src="/images/lab-process.webp"
              alt="Bico metálico de precisão imprimindo objeto arquitetônico no laboratório NEX3D"
              loading="lazy"
            />
          </div>

          <div className="lab-banner__content">
            <span className="mono-eyebrow mono-eyebrow--dark">
              <span className="mono-eyebrow-dot" />
              ENGENHARIA & QUALIDADE NEX3D
            </span>
            <h2 className="section-heading" style={{ color: '#FFFFFF' }}>
              Não parece plástico. <em>Parece produto de galeria.</em>
            </h2>
            <p className="section-subtitle section-subtitle--dark">
              Cada objeto passa por perfil exclusivo de aceleração, secagem ativa de filamento e
              controle dimensional com paquímetro antes de sair do nosso laboratório.
            </p>

            <div className="process-steps">
              {PROCESS_STEPS.map((step) => (
                <div key={step.num} className="process-step">
                  <div className="process-step__num">ETAPA {step.num}</div>
                  <div className="process-step__title">{step.title}</div>
                  <div style={{ fontSize: '0.76rem', color: 'var(--ink-on-dark-muted)', marginTop: 4 }}>
                    {step.desc}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="section-header section-header--split">
          <div>
            <span className="mono-eyebrow">ENGENHARIA DE MATERIAIS</span>
            <h3 className="section-heading" style={{ marginTop: 8 }}>
              Compare nossos <em>materiais</em> de produção
            </h3>
          </div>
          <p className="section-subtitle">
            Selecionamos compostos premium para unir estética minimalista, durabilidade real e
            precisão de encaixe.
          </p>
        </div>

        <div className="materials-grid">
          {MATERIAL_SPECS.map((mat, idx) => (
            <article
              key={mat.id}
              className="material-card liquid-glass-card"
              data-reveal=""
              style={{ '--reveal-delay': `${idx * 85}ms` } as React.CSSProperties}
            >
              <div className="material-card__head">
                <span className="material-card__code">{mat.code}</span>
                <span
                  style={{
                    fontFamily: 'var(--font-mono)',
                    fontSize: '0.72rem',
                    color: 'var(--nex-cyan)',
                    fontWeight: 600,
                  }}
                >
                  {mat.layerPrecision}
                </span>
              </div>

              <div>
                <h4 className="material-card__name">{mat.name}</h4>
                <p style={{ fontSize: '0.86rem', color: 'var(--ink-secondary)', marginTop: 6 }}>
                  {mat.tagline}
                </p>
              </div>

              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: '1fr 1fr',
                  gap: 8,
                  padding: '10px 12px',
                  borderRadius: 'var(--radius-sm)',
                  background: 'var(--bg-canvas)',
                  fontSize: '0.76rem',
                }}
              >
                <div>
                  <div style={{ color: 'var(--ink-muted)' }}>Resist. Térmica</div>
                  <strong>{mat.heatResistance}</strong>
                </div>
                <div>
                  <div style={{ color: 'var(--ink-muted)' }}>Superfície</div>
                  <strong>{mat.finishType.split(' ').slice(0, 2).join(' ')}</strong>
                </div>
              </div>

              <div className="meter">
                <div className="meter__head">
                  <span>Resistência Mecânica</span>
                  <strong>{mat.strengthScore}/100</strong>
                </div>
                <div className="meter__track">
                  <div className="meter__fill" style={{ width: `${mat.strengthScore}%` }} />
                </div>
              </div>

              <div className="meter">
                <div className="meter__head">
                  <span>Fidelidade de Detalhe</span>
                  <strong>{mat.detailScore}/100</strong>
                </div>
                <div className="meter__track">
                  <div
                    className="meter__fill"
                    style={{ width: `${mat.detailScore}%`, background: 'var(--nex-cyan)' }}
                  />
                </div>
              </div>

              <div className="material-tags">
                {mat.idealFor.map((tag) => (
                  <span key={tag} className="material-tag">
                    {tag}
                  </span>
                ))}
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
