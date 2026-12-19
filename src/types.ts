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
  model3d?: string;
  material: MaterialCode;
  layerHeight: string;
  printTimeHours: number;
  leadTimeDays: string;
  rating: number;
  reviewCount: number;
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

export interface CustomerReview {
  id: string;
  author: string;
  city: string;
  productName: string;
  rating: number;
  date: string;
  comment: string;
  verified: boolean;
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
