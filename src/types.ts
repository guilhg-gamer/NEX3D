export type CategoryId =
  | 'todos'
  | 'chaveiros'
  | 'colecionaveis'
  | 'decoracao'
  | 'setup'
  | 'utilitarios';

export type MaterialCode = 'PLA+ Matte' | 'PLA Silk' | 'PETG Técnico' | 'PETG-CF' | 'Resina 8K';

export interface FilamentColor {
  id: string;
  name: string;
  hex: string;
  finish: string;
  borderHex?: string;
}

export interface ProductSize {
  id: 'P' | 'M' | 'G';
  label: string;
  dimensions: string;
  priceDelta: number;
  weightGrams: number;
}

export interface PrintFinishOption {
  id: 'standard' | 'ultra';
  label: string;
  layerHeight: string;
  description: string;
  priceDelta: number;
}

/** Palco colorido da peça na vitrine. Sem isto, o site usa a foto normal. */
export interface ProductStage {
  /** foto recortada, fundo transparente (400 × 720) */
  cutout: string;
  /** desenho das juntas em Bicho.tsx */
  rig: 'rabo-longo' | 'pendurado' | 'foca';
  background: string;
  /** cor do texto sobre o palco e a cor que contrasta com ela, para o botão cheio */
  ink: string;
  inverse: string;
  /** palavra gigante atrás da peça, cor e largura dela em em (fonte NEX3D) */
  word: string;
  wordColor: string;
  wordEm: number;
  /** object-position que enquadra o rosto na miniatura */
  face: string;
}

export interface Product {
  id: string;
  sku: string;
  slug: string;
  name: string;
  subtitle: string;
  category: Exclude<CategoryId, 'todos'>;
  categoryLabel: string;
  badge?: string;
  price: number;
  compareAtPrice?: number;
  image: string;
  stage?: ProductStage;
  model3d?: string;
  material: MaterialCode;
  layerHeight: string;
  printTimeHours: number;
  leadTimeDays: string;
  featuredRank: number;
  isNew?: boolean;
  description: string;
  highlights: string[];
  colors: FilamentColor[];
  sizes: ProductSize[];
  finishes: PrintFinishOption[];
}

export interface CartItem {
  cartKey: string;
  productId: string;
  name: string;
  image: string;
  sku: string;
  unitPrice: number;
  quantity: number;
  colorName: string;
  colorHex: string;
  sizeLabel: string;
  finishLabel: string;
  material: string;
  isCustomQuote?: boolean;
  customSpecs?: string;
}

export interface ShippingOption {
  id: string;
  label: string;
  carrier: string;
  eta: string;
  price: number;
}

export interface MaterialSpecCard {
  id: string;
  code: string;
  name: string;
  tagline: string;
  layerPrecision: string;
  heatResistance: string;
  strengthScore: number;
  detailScore: number;
  finishType: string;
  idealFor: string[];
  accentHex: string;
}

export interface FaqItem {
  id: string;
  question: string;
  answer: string;
}

export interface StlAnalysisResult {
  fileName: string;
  fileSizeKb: number;
  triangles: number;
  dimX: number;
  dimY: number;
  dimZ: number;
  volumeCm3: number;
  parsedSuccessfully: boolean;
}
