import { useMemo, useRef, useState } from 'react';
import {
  Box,
  CheckCircle2,
  FileUp,
  Loader2,
  MessageCircle,
  ShoppingBag,
  Trash2,
} from 'lucide-react';
import { FILAMENT_COLORS } from '../data/products';
import type { CartItem, FilamentColor, StlAnalysisResult } from '../types';
import { buildWhatsAppUrl, formatBRL, getPixPrice } from '../utils/format';
import { parseStlFile } from '../utils/stlParser';

interface CustomQuoteStudioProps {
  onAddCustomToCart: (item: CartItem) => void;
}

const QUOTE_MATERIALS = [
  { id: 'pla-matte', name: 'PLA+ Matte', meta: 'Decor & Design', ratePerCm3: 0.48, density: 1.24 },
  { id: 'petg', name: 'PETG Técnico', meta: 'Uso Diário / Calor', ratePerCm3: 0.58, density: 1.27 },
  { id: 'petg-cf', name: 'PETG-CF Carbono', meta: 'Alta Rigidez', ratePerCm3: 0.88, density: 1.32 },
  { id: 'resin-8k', name: 'Resina 8K Ultra', meta: '0.03mm Detalhe', ratePerCm3: 1.25, density: 1.18 },
] as const;

const INFILL_OPTIONS = [
  { id: 15, label: '15% Decorativo', factor: 0.28 },
  { id: 35, label: '35% Funcional', factor: 0.45 },
  { id: 80, label: '80% Estrutural', factor: 0.78 },
] as const;

const LAYER_OPTIONS = [
  { id: '0.20mm', label: '0.20 mm Padrão', mult: 1.0 },
  { id: '0.12mm', label: '0.12 mm Fino', mult: 1.22 },
  { id: '0.08mm', label: '0.08 mm Galeria', mult: 1.45 },
] as const;

const QUOTE_COLORS: FilamentColor[] = [
  FILAMENT_COLORS.obsidian,
  FILAMENT_COLORS.porcelain,
  FILAMENT_COLORS.nexBlue,
  FILAMENT_COLORS.graphiteCf,
  FILAMENT_COLORS.terracotta,
  FILAMENT_COLORS.titanium,
];

export function CustomQuoteStudio({ onAddCustomToCart }: CustomQuoteStudioProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [stlInfo, setStlInfo] = useState<StlAnalysisResult | null>(null);
  const [analyzing, setAnalyzing] = useState(false);

  const [dimX, setDimX] = useState(110);
  const [dimY, setDimY] = useState(85);
  const [dimZ, setDimZ] = useState(70);
  const [materialId, setMaterialId] = useState<(typeof QUOTE_MATERIALS)[number]['id']>('petg-cf');
  const [infill, setInfill] = useState<(typeof INFILL_OPTIONS)[number]['id']>(35);
  const [layer, setLayer] = useState<(typeof LAYER_OPTIONS)[number]['id']>('0.12mm');
  const [color, setColor] = useState<FilamentColor>(QUOTE_COLORS[0]);
  const [quantity, setQuantity] = useState(1);
  const [projectName, setProjectName] = useState('');

  const selectedMaterial =
    QUOTE_MATERIALS.find((m) => m.id === materialId) ?? QUOTE_MATERIALS[0];
  const selectedInfill = INFILL_OPTIONS.find((i) => i.id === infill) ?? INFILL_OPTIONS[1];
  const selectedLayer = LAYER_OPTIONS.find((l) => l.id === layer) ?? LAYER_OPTIONS[1];

  const estimate = useMemo(() => {
    const boundingCm3 = (dimX * dimY * dimZ) / 1000;
    const baseVolumeCm3 = stlInfo?.volumeCm3
      ? stlInfo.volumeCm3
      : Math.max(8, boundingCm3 * 0.28);

    const effectiveMaterialCm3 =
      materialId === 'resin-8k'
        ? baseVolumeCm3 * 0.85
        : baseVolumeCm3 * (0.35 + selectedInfill.factor);

    const weightGrams = Math.max(12, Math.round(effectiveMaterialCm3 * selectedMaterial.density));
    const setupFee = materialId === 'resin-8k' ? 28 : 18;
    const rawUnit =
      setupFee +
      effectiveMaterialCm3 * selectedMaterial.ratePerCm3 * selectedLayer.mult;

    // Desconto progressivo por lote
    const batchMultiplier = quantity >= 10 ? 0.84 : quantity >= 5 ? 0.9 : quantity >= 3 ? 0.95 : 1;
    const unitPrice = Math.max(34.9, Math.round(rawUnit * batchMultiplier * 10) / 10);
    const totalPrice = unitPrice * quantity;
    const printHours = Math.max(
      1.2,
      Number(((effectiveMaterialCm3 / 14) * selectedLayer.mult).toFixed(1))
    );

    return {
      weightGrams,
      unitPrice,
      totalPrice,
      pixTotal: getPixPrice(totalPrice),
      printHours,
      batchDiscountPct: Math.round((1 - batchMultiplier) * 100),
    };
  }, [dimX, dimY, dimZ, stlInfo, materialId, selectedInfill, selectedMaterial, selectedLayer, quantity]);

  async function handleFile(file: File | undefined) {
    if (!file || analyzing) return;
    setAnalyzing(true);
    try {
      const result = await parseStlFile(file);
      setStlInfo(result);
      setDimX(result.dimX);
      setDimY(result.dimY);
      setDimZ(result.dimZ);
      if (!projectName) {
        setProjectName(file.name.replace(/\.[^.]+$/, ''));
      }
    } catch {
      // arquivo ilegível: mantém as medidas que já estavam na tela
    } finally {
      setAnalyzing(false);
    }
  }

  function applyPreset(
    label: string,
    x: number,
    y: number,
    z: number,
    mat: (typeof QUOTE_MATERIALS)[number]['id'],
    inf: (typeof INFILL_OPTIONS)[number]['id']
  ) {
    setStlInfo(null);
    setProjectName(label);
    setDimX(x);
    setDimY(y);
    setDimZ(z);
    setMaterialId(mat);
    setInfill(inf);
  }

  function handleAddQuote() {
    const title = projectName.trim()
      ? `Sob Medida: ${projectName.trim()}`
      : 'Impressão 3D Sob Medida';
    const specs = `${dimX}×${dimY}×${dimZ}mm · ${selectedMaterial.name} · Infill ${infill}% · ${
      materialId === 'resin-8k' ? '0.03mm' : layer
    }${stlInfo ? ` · Arquivo: ${stlInfo.fileName}` : ''}`;

    onAddCustomToCart({
      cartKey: `custom-${Date.now()}`,
      productId: 'custom-3d-quote',
      name: title,
      image: '/images/lab-process.webp',
      sku: 'NX-CUSTOM',
      unitPrice: estimate.unitPrice,
      quantity,
      colorName: color.name,
      colorHex: color.hex,
      sizeLabel: `${dimX}×${dimY}×${dimZ} mm`,
      finishLabel: materialId === 'resin-8k' ? 'Resina 8K 0.03mm' : `${layer} · ${infill}%`,
      material: selectedMaterial.name,
      isCustomQuote: true,
      customSpecs: specs,
    });
  }

  const whatsappMessage = [
    'Olá NEX3D! Gostaria de confirmar um projeto de impressão 3D sob medida:',
    `• Projeto: ${projectName.trim() || 'Peça personalizada'}`,
    stlInfo ? `• Arquivo: ${stlInfo.fileName} (${stlInfo.fileSizeKb} KB)` : '• Arquivo: vou enviar por aqui',
    `• Dimensões: ${dimX} × ${dimY} × ${dimZ} mm`,
    `• Material: ${selectedMaterial.name}`,
    `• Cor: ${color.name}`,
    `• Acabamento: ${materialId === 'resin-8k' ? 'Resina 8K (0.03mm)' : `${layer} · Preenchimento ${infill}%`}`,
    `• Quantidade: ${quantity} un.`,
    `• Estimativa no site: ${formatBRL(estimate.totalPrice)} (${formatBRL(estimate.pixTotal)} no Pix)`,
  ].join('\n');

  return (
    <section id="sob-medida" className="section section--dark">
      <div className="container">
        <div className="section-header section-header--split">
          <div>
            <span className="mono-eyebrow mono-eyebrow--dark">
              <span className="mono-eyebrow-dot" />
              SUA IDEIA, IMPRESSA EM 3D · ORÇAMENTO NA HORA
            </span>
            <h2 className="section-heading" style={{ color: '#FFFFFF', marginTop: 10 }}>
              O que vamos <em>criar hoje?</em>
            </h2>
          </div>
          <p className="section-subtitle section-subtitle--dark">
            Suba seu arquivo 3D para leitura automática de dimensões no navegador ou ajuste as
            medidas em milímetros para simular preço, peso e prazo imediatamente.
          </p>
        </div>

        <div className="studio-grid">
          <div className="studio-panel liquid-glass-card" data-reveal="">
            {/* Upload de Arquivo .STL / .OBJ / .3MF */}
            <div>
              <input
                ref={fileInputRef}
                type="file"
                accept=".stl,.obj,.3mf"
                className="sr-only"
                onChange={(e) => handleFile(e.target.files?.[0])}
              />
              <div
                className={`upload-zone ${isDragging ? 'upload-zone--drag' : ''}`}
                role="button"
                tabIndex={0}
                onClick={() => fileInputRef.current?.click()}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    fileInputRef.current?.click();
                  }
                }}
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDragging(false);
                  handleFile(e.dataTransfer.files?.[0]);
                }}
              >
                <div className="upload-zone__icon">
                  {analyzing ? <Loader2 size={22} className="spin" /> : <FileUp size={22} />}
                </div>
                <div className="upload-zone__title" aria-live="polite">
                  {analyzing ? 'Analisando seu arquivo…' : 'Toque ou arraste seu arquivo .STL, .OBJ ou .3MF'}
                </div>
                <div className="upload-zone__sub">
                  Leitura instantânea local de geometria (.STL) · Privacidade total no seu aparelho
                </div>
              </div>

              {stlInfo && (
                <div className="stl-pill" style={{ marginTop: 12 }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                    <CheckCircle2 size={16} />
                    <strong>{stlInfo.fileName}</strong>
                    <span>
                      ({stlInfo.dimX}×{stlInfo.dimY}×{stlInfo.dimZ}mm
                      {stlInfo.triangles > 0 ? ` · ${stlInfo.triangles.toLocaleString('pt-BR')} triângulos` : ''})
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setStlInfo(null)}
                    style={{ color: '#FCA5A5', display: 'inline-flex', alignItems: 'center', gap: 4 }}
                  >
                    <Trash2 size={14} /> Remover
                  </button>
                </div>
              )}
            </div>

            {/* Presets rápidos para quem ainda não tem o arquivo */}
            <div className="field-group">
              <div className="field-label">
                <span>Ou teste com um exemplo rápido</span>
              </div>
              <div className="preset-chips">
                <button
                  type="button"
                  className="preset-chip"
                  onClick={() => applyPreset('Suporte Customizado', 120, 85, 65, 'petg', 35)}
                >
                  Suporte de Setup (120×85mm)
                </button>
                <button
                  type="button"
                  className="preset-chip"
                  onClick={() => applyPreset('Peça Mecânica Carbono', 95, 95, 42, 'petg-cf', 80)}
                >
                  Peça Técnica PETG-CF
                </button>
                <button
                  type="button"
                  className="preset-chip"
                  onClick={() => applyPreset('Miniatura Colecionável 8K', 55, 55, 110, 'resin-8k', 35)}
                >
                  Miniatura Resina 8K
                </button>
              </div>
            </div>

            {/* Nome opcional + Dimensões */}
            <div className="field-group">
              <label className="field-label" htmlFor="custom-project-name">
                <span>Nome do Projeto (Opcional)</span>
              </label>
              <input
                id="custom-project-name"
                type="text"
                value={projectName}
                onChange={(e) => setProjectName(e.target.value)}
                placeholder="Ex: Suporte controle PS5, engrenagem reposição, busto..."
                className="text-input"
                style={{
                  background: 'rgba(255,255,255,0.05)',
                  borderColor: 'var(--border-dark-strong)',
                  color: '#FFFFFF',
                }}
              />
            </div>

            <div className="field-group">
              <div className="field-label">
                <span>Dimensões da Peça (mm)</span>
                <strong>
                  {dimX} × {dimY} × {dimZ} mm
                </strong>
              </div>
              <div className="dims-grid">
                <div className="dim-slider-box">
                  <div className="field-label">
                    <span>Largura (X)</span>
                    <strong>{dimX} mm</strong>
                  </div>
                  <input
                    type="range"
                    min={20}
                    max={300}
                    value={dimX}
                    onChange={(e) => {
                      setStlInfo(null);
                      setDimX(Number(e.target.value));
                    }}
                    aria-label="Largura em milímetros"
                  />
                </div>
                <div className="dim-slider-box">
                  <div className="field-label">
                    <span>Profund. (Y)</span>
                    <strong>{dimY} mm</strong>
                  </div>
                  <input
                    type="range"
                    min={20}
                    max={300}
                    value={dimY}
                    onChange={(e) => {
                      setStlInfo(null);
                      setDimY(Number(e.target.value));
                    }}
                    aria-label="Profundidade em milímetros"
                  />
                </div>
                <div className="dim-slider-box">
                  <div className="field-label">
                    <span>Altura (Z)</span>
                    <strong>{dimZ} mm</strong>
                  </div>
                  <input
                    type="range"
                    min={15}
                    max={320}
                    value={dimZ}
                    onChange={(e) => {
                      setStlInfo(null);
                      setDimZ(Number(e.target.value));
                    }}
                    aria-label="Altura em milímetros"
                  />
                </div>
              </div>
            </div>

            {/* Material */}
            <div className="field-group">
              <div className="field-label">
                <span>Material Técnico</span>
                <strong>{selectedMaterial.name}</strong>
              </div>
              <div className="option-grid">
                {QUOTE_MATERIALS.map((mat) => (
                  <button
                    key={mat.id}
                    type="button"
                    className={`dark-option-btn ${materialId === mat.id ? 'dark-option-btn--active' : ''}`}
                    onClick={() => setMaterialId(mat.id)}
                  >
                    <span className="dark-option-btn__title">{mat.name}</span>
                    <span className="dark-option-btn__meta">{mat.meta}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Infill e Camada (quando não é Resina) */}
            {materialId !== 'resin-8k' && (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 18 }}>
                <div className="field-group">
                  <div className="field-label">
                    <span>Preenchimento Interno</span>
                    <strong>{infill}%</strong>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {INFILL_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        className={`dark-option-btn ${infill === opt.id ? 'dark-option-btn--active' : ''}`}
                        style={{ padding: '10px 14px' }}
                        onClick={() => setInfill(opt.id)}
                      >
                        <span className="dark-option-btn__title">{opt.label}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="field-group">
                  <div className="field-label">
                    <span>Altura de Camada</span>
                    <strong>{layer}</strong>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {LAYER_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        className={`dark-option-btn ${layer === opt.id ? 'dark-option-btn--active' : ''}`}
                        style={{ padding: '10px 14px' }}
                        onClick={() => setLayer(opt.id)}
                      >
                        <span className="dark-option-btn__title">{opt.label}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* Cor e Quantidade */}
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 18, alignItems: 'center' }}>
              <div className="field-group">
                <div className="field-label">
                  <span>Cor Principal:</span>
                  <strong style={{ marginLeft: 6 }}>{color.name}</strong>
                </div>
                <div className="swatch-row">
                  {QUOTE_COLORS.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      className={`swatch-dot ${color.id === c.id ? 'swatch-dot--active' : ''}`}
                      style={{
                        width: 28,
                        height: 28,
                        backgroundColor: c.hex,
                        borderColor: c.borderHex ?? 'rgba(255,255,255,0.2)',
                      }}
                      onClick={() => setColor(c)}
                      title={c.name}
                      aria-label={`Selecionar cor ${c.name}`}
                    />
                  ))}
                </div>
              </div>

              <div className="field-group">
                <div className="field-label">
                  <span>Quantidade (Lote)</span>
                </div>
                <div
                  className="qty-stepper"
                  style={{ borderColor: 'var(--border-dark-strong)', color: '#FFFFFF' }}
                >
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    aria-label="Diminuir quantidade"
                  >
                    −
                  </button>
                  <span>{quantity}</span>
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.min(50, q + 1))}
                    aria-label="Aumentar quantidade"
                  >
                    +
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Card Resumo ao Vivo */}
          <aside className="quote-summary liquid-glass-card" data-reveal="" style={{ '--reveal-delay': '90ms' } as React.CSSProperties} aria-label="Resumo do orçamento 3D">
            <div className="quote-blueprint">
              <div>
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.68rem', color: '#93C5FD' }}>
                  ESTIMATIVA INSTANTÂNEA NEX3D
                </div>
                <div style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: '1.08rem', marginTop: 2 }}>
                  {projectName.trim() || 'Projeto Personalizado'}
                </div>
              </div>
              <Box size={28} color="#60A5FA" />
            </div>

            <div className="quote-specs-list">
              <div className="quote-specs-row">
                <span>Volume / Dimensões</span>
                <strong>
                  {dimX}×{dimY}×{dimZ} mm
                </strong>
              </div>
              <div className="quote-specs-row">
                <span>Material & Cor</span>
                <strong>
                  {selectedMaterial.name} · {color.name}
                </strong>
              </div>
              <div className="quote-specs-row">
                <span>Peso Estimado (un.)</span>
                <strong>~{estimate.weightGrams} g</strong>
              </div>
              <div className="quote-specs-row">
                <span>Tempo de Máquina</span>
                <strong>~{estimate.printHours} h / peça</strong>
              </div>
              <div className="quote-specs-row">
                <span>Valor Unitário</span>
                <strong>
                  {formatBRL(estimate.unitPrice)}
                  {estimate.batchDiscountPct > 0 ? ` (-${estimate.batchDiscountPct}% lote)` : ''}
                </strong>
              </div>
            </div>

            <div className="quote-price-box">
              <span style={{ fontSize: '0.78rem', color: 'var(--ink-on-dark-muted)' }}>
                Total estimado ({quantity} {quantity === 1 ? 'peça' : 'peças'})
              </span>
              <div className="quote-price-main">{formatBRL(estimate.totalPrice)}</div>
              <div className="quote-price-pix">
                {formatBRL(estimate.pixTotal)} à vista no Pix (5% OFF)
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <button type="button" className="btn btn--primary btn--full" onClick={handleAddQuote}>
                <ShoppingBag size={17} />
                Adicionar Orçamento à Sacola
              </button>

              <a
                href={buildWhatsAppUrl(whatsappMessage)}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn--whatsapp btn--full"
              >
                <MessageCircle size={17} />
                Enviar Projeto no WhatsApp
              </a>
            </div>

            <p style={{ fontSize: '0.74rem', color: 'var(--ink-on-dark-muted)', lineHeight: 1.5 }}>
              Dica: pedidos a partir de 3 unidades recebem desconto automático de lote (até 16% OFF).
              Também produzimos peças corporativas, brindes e protótipos B2B.
            </p>
          </aside>
        </div>
      </div>
    </section>
  );
}
