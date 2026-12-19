import type {
  CategoryId,
  CustomerReview,
  FaqItem,
  FilamentColor,
  MaterialSpecCard,
  Product,
} from '../types';

export const FILAMENT_COLORS: Record<string, FilamentColor> = {
  obsidian: {
    id: 'obsidian',
    name: 'Obsidian Matte',
    hex: '#161922',
    finish: 'Fosco Arquitetônico',
  },
  porcelain: {
    id: 'porcelain',
    name: 'Porcelana Off-White',
    hex: '#F2EFE9',
    finish: 'Fosco Mineral',
    borderHex: '#D1D5DB',
  },
  nexBlue: {
    id: 'nex-blue',
    name: 'Azul NEX3D',
    hex: '#0066FF',
    finish: 'Acetinado Signature',
  },
  graphiteCf: {
    id: 'graphite-cf',
    name: 'Grafite Carbono',
    hex: '#2C313C',
    finish: 'Fibra de Carbono',
  },
  terracotta: {
    id: 'terracotta',
    name: 'Terracota Fosco',
    hex: '#B85D43',
    finish: 'Fosco Orgânico',
  },
  titanium: {
    id: 'titanium',
    name: 'Titânio Seda',
    hex: '#8C96A6',
    finish: 'Metálico Suave',
  },
  sand: {
    id: 'sand',
    name: 'Areia Mineral',
    hex: '#D6CCBE',
    finish: 'Fosco Natural',
    borderHex: '#C4B8A8',
  },
  whiteBlack: {
    id: 'white-black',
    name: 'Branco & Preto',
    hex: '#F4F5F7',
    finish: 'Multi-Cor Fosco',
    borderHex: '#CBD5E1',
  },
  goldSilk: {
    id: 'gold-silk',
    name: 'Dourado Silk & Branco',
    hex: '#D4A024',
    finish: 'Seda Metálico',
    borderHex: '#F3D179',
  },
  blackWhite: {
    id: 'black-white',
    name: 'Preto & Branco',
    hex: '#161922',
    finish: 'Multi-Cor Fosco',
    borderHex: '#475569',
  },
};

export const CATEGORIES: { id: CategoryId; label: string; shortLabel: string; countLabel: string }[] = [
  { id: 'todos', label: 'Toda a Coleção', shortLabel: 'Todos', countLabel: '04' },
  { id: 'chaveiros', label: 'Chaveiros Articulados', shortLabel: 'Chaveiros', countLabel: '04' },
];

export const PRODUCTS: Product[] = [
  {
    id: 'chaveiro-guaxinim-preto',
    sku: 'NX-CHV-001',
    slug: 'chaveiro-guaxinim-articulado-preto',
    name: 'Chaveiro Guaxinim Articulado',
    subtitle: 'Guaxinim preto e branco com cauda longa articulada print-in-place e argola metálica',
    category: 'chaveiros',
    categoryLabel: 'Chaveiros Articulados',
    badge: 'Destaque',
    price: 25.0,
    image: '/images/prod-chaveiro-guaxinim.webp',
    model3d: '/models/chaveiro-guaxinim.glb',
    material: 'PLA+ Matte',
    layerHeight: '0.12mm',
    printTimeHours: 1.8,
    leadTimeDays: '1 dia útil',
    rating: 5.0,
    reviewCount: 28,
    featuredRank: 1,
    isNew: true,
    description:
      'Chaveiro colecionável impresso em 3D multi-cor em preto fosco e branco, com rosto clássico de guaxinim e cauda longa segmentada totalmente articulada que se movimenta com fluidez. Já vai montado com corrente e argola metálica reforçada.',
    highlights: [
      'Cauda longa com segmentos flexíveis articulados em uma única impressão',
      'Impressão multi-cor nativa em preto fosco e branco (sem pintura que descasca)',
      'Acompanha corrente e argola metálica prateada pronta para usar',
      'Visualização 3D interativa disponível aqui na página',
    ],
    colors: [FILAMENT_COLORS.blackWhite],
    sizes: [
      { id: 'M', label: 'Chaveiro (11 cm)', dimensions: '42 × 24 × 112 mm', priceDelta: 0, weightGrams: 22 },
    ],
    finishes: [
      {
        id: 'standard',
        label: 'Multi-Cor 0.12mm',
        layerHeight: '0.12mm',
        description: 'Camadas finas e articulações soltas de fábrica',
        priceDelta: 0,
      },
    ],
  },
  {
    id: 'chaveiro-gatinho-dourado',
    sku: 'NX-CHV-002',
    slug: 'chaveiro-gatinho-dourado-articulado',
    name: 'Chaveiro Gatinho Dourado',
    subtitle: 'Gatinho em filamento Dourado Silk metálico e branco com cauda articulada',
    category: 'chaveiros',
    categoryLabel: 'Chaveiros Articulados',
    badge: 'Novo',
    price: 20.0,
    image: '/images/prod-chaveiro-gatinho.webp',
    model3d: '/models/chaveiro-gatinho.glb',
    material: 'PLA Silk',
    layerHeight: '0.12mm',
    printTimeHours: 1.6,
    leadTimeDays: '1 dia útil',
    rating: 5.0,
    reviewCount: 34,
    featuredRank: 2,
    isNew: true,
    description:
      'Brilho acetinado de filamento Dourado Silk combinado ao branco porcelana em um gatinho sorridente super detalhado. A cauda intercalada em dourado e branco é 100% articulada, trazendo movimento suave para suas chaves, mochila ou bolsa.',
    highlights: [
      'Filamento Dourado Silk com brilho metálico natural de destaque',
      'Cauda flexi intercalada em 6 segmentos articulados branco e dourado',
      'Leve, resistente para o dia a dia e com argola metálica inclusa',
      'Produzido camada por camada em São Luís — MA',
    ],
    colors: [FILAMENT_COLORS.goldSilk],
    sizes: [
      { id: 'M', label: 'Chaveiro (10 cm)', dimensions: '40 × 22 × 100 mm', priceDelta: 0, weightGrams: 19 },
    ],
    finishes: [
      {
        id: 'standard',
        label: 'Silk Multi-Cor 0.12mm',
        layerHeight: '0.12mm',
        description: 'Brilho seda metálico com detalhes nítidos nas patinhas',
        priceDelta: 0,
      },
    ],
  },
  {
    id: 'chaveiro-cachorrinho-branco',
    sku: 'NX-CHV-003',
    slug: 'chaveiro-cachorrinho-branco-articulado',
    name: 'Chaveiro Cachorrinho Articulado',
    subtitle: 'Cachorrinho branco articulado com patinhas marcadas e rabinho curvo',
    category: 'chaveiros',
    categoryLabel: 'Chaveiros Articulados',
    badge: 'Novo',
    price: 15.0,
    image: '/images/prod-chaveiro-cachorrinho.webp',
    model3d: '/models/chaveiro-cachorrinho.glb',
    material: 'PLA+ Matte',
    layerHeight: '0.12mm',
    printTimeHours: 1.2,
    leadTimeDays: '1 dia útil',
    rating: 4.9,
    reviewCount: 25,
    featuredRank: 3,
    isNew: true,
    description:
      'Fofo, leve e articulado na cintura para balançar nas suas chaves ou mochila. Impresso em PLA+ branco com detalhes pretos nos olhinhos, focinho sorridente e almofadinhas das patinhas, finalizado com corrente e argola metálica.',
    highlights: [
      'Corpo articulado print-in-place com movimento suave na cintura',
      'Detalhes em alto contraste nos olhos, sorriso e patinhas',
      'Acompanha corrente e argola metálica prateada reforçada',
      'Ótima opção de presente criativo em São Luís — MA',
    ],
    colors: [FILAMENT_COLORS.whiteBlack],
    sizes: [
      { id: 'M', label: 'Chaveiro (6,5 cm)', dimensions: '44 × 24 × 65 mm', priceDelta: 0, weightGrams: 15 },
    ],
    finishes: [
      {
        id: 'standard',
        label: 'Multi-Cor 0.12mm',
        layerHeight: '0.12mm',
        description: 'Acabamento limpo e resistente para uso diário',
        priceDelta: 0,
      },
    ],
  },
  {
    id: 'chaveiro-foca-branca',
    sku: 'NX-CHV-004',
    slug: 'chaveiro-foca-branca-articulada',
    name: 'Chaveiro Foca Articulada',
    subtitle: 'Foquinha branca articulada em 3 segmentos com olhinhos pretos e argola',
    category: 'chaveiros',
    categoryLabel: 'Chaveiros Articulados',
    badge: 'Novo',
    price: 15.0,
    image: '/images/prod-chaveiro-foca.webp',
    model3d: '/models/chaveiro-foca.glb',
    material: 'PLA+ Matte',
    layerHeight: '0.12mm',
    printTimeHours: 1.1,
    leadTimeDays: '1 dia útil',
    rating: 4.9,
    reviewCount: 21,
    featuredRank: 4,
    isNew: true,
    description:
      'Mini foca branca articulada em segmentos que ondulam na palma da mão. Impressa em 3D com olhinhos e focinho pretos em destaque, nadadeiras laterais e cauda com engate para corrente e argola metálica inclusa.',
    highlights: [
      'Corpo dividido em segmentos articulados com movimento relaxante',
      'Olhos e focinho pretos integrados direto na impressão 3D',
      'Compacta, leve e pronta para chaves, estojos ou mochilas',
      'Acompanha corrente e argola metálica prateada',
    ],
    colors: [FILAMENT_COLORS.whiteBlack],
    sizes: [
      { id: 'M', label: 'Chaveiro (7 cm)', dimensions: '46 × 26 × 70 mm', priceDelta: 0, weightGrams: 14 },
    ],
    finishes: [
      {
        id: 'standard',
        label: 'Multi-Cor 0.12mm',
        layerHeight: '0.12mm',
        description: 'Camadas precisas com articulações soltas',
        priceDelta: 0,
      },
    ],
  },
];

export const MATERIAL_SPECS: MaterialSpecCard[] = [
  {
    id: 'pla-matte',
    code: 'MAT-01',
    name: 'PLA+ Matte Arquitetônico',
    tagline: 'Acabamento fosco aveludado de galeria com origem biorrenovável.',
    layerPrecision: '0.08 — 0.16 mm',
    heatResistance: 'Até 58 °C',
    strengthScore: 76,
    detailScore: 92,
    finishType: 'Fosco mineral sem brilho plástico',
    idealFor: ['Luminárias e vasos', 'Decoração interna', 'Peças articuladas'],
    accentHex: '#0066FF',
  },
  {
    id: 'petg-cf',
    code: 'MAT-02',
    name: 'PETG-CF Fibra de Carbono',
    tagline: 'Rigidez estrutural industrial com microtextura acetinada de carbono.',
    layerPrecision: '0.12 — 0.20 mm',
    heatResistance: 'Até 85 °C',
    strengthScore: 96,
    detailScore: 86,
    finishType: 'Grafite micro-fosco de alta rigidez',
    idealFor: ['Suportes de setup', 'Peças funcionais e mecânicas', 'Acessórios EDC e automotivos'],
    accentHex: '#38BDF8',
  },
  {
    id: 'resin-8k',
    code: 'MAT-03',
    name: 'Resina MSLA 8K Ultra',
    tagline: 'Fotopolimerização de 30 mícrons para esculturas e protótipos perfeitos.',
    layerPrecision: '0.02 — 0.05 mm',
    heatResistance: 'Até 72 °C',
    strengthScore: 72,
    detailScore: 100,
    finishType: 'Porcelana lisa sem camadas visíveis',
    idealFor: ['Esculturas e bustos', 'Miniaturas premium', 'Protótipos de alta precisão'],
    accentHex: '#A78BFA',
  },
];

export const CUSTOMER_REVIEWS: CustomerReview[] = [
  {
    id: 'rev-1',
    author: 'Rafael Mendonça',
    city: 'São Luís, MA',
    productName: 'Chaveiro Guaxinim Articulado',
    rating: 5,
    date: 'Há 3 dias',
    comment:
      'A cauda articulada do guaxinim é viciante de mexer e o contraste do preto com branco ficou muito limpo. Recebi rapidinho aqui no Renascença, super bem embalado.',
    verified: true,
  },
  {
    id: 'rev-2',
    author: 'Camila Ferreira',
    city: 'São Luís, MA',
    productName: 'Chaveiro Gatinho Dourado',
    rating: 5,
    date: 'Há 1 semana',
    comment:
      'O dourado silk brilha demais pessoalmente! Comprei pra dar de presente junto com o cachorrinho branco e todo mundo perguntou onde tinha comprado.',
    verified: true,
  },
  {
    id: 'rev-3',
    author: 'Lucas Andrade',
    city: 'São Luís, MA',
    productName: 'Chaveiro Cachorrinho Articulado',
    rating: 5,
    date: 'Há 2 semanas',
    comment:
      'O cachorrinho e a foca ficaram muito fofos e bem acabados nas patinhas e olhinhos. Entrega rápida aqui na Cohama e ainda peguei o desconto no Pix!',
    verified: true,
  },
];

export const FAQ_ITEMS: FaqItem[] = [
  {
    id: 'faq-1',
    question: 'As peças têm acabamento bonito mesmo de perto? Dá para ver marcas de impressão?',
    answer:
      'Cada peça é produzida camada por camada em impressoras calibradas com materiais foscos (PLA+ e fibra de carbono) ou Resina 8K. Em vez de brilho plástico comum, você recebe um objeto com toque suave e visual limpo — na linha Resina 8K as camadas são quase invisíveis.',
  },
  {
    id: 'faq-2',
    question: 'Posso enviar meu próprio arquivo .STL ou pedir uma peça personalizada?',
    answer:
      'Com certeza! Na seção "Sua ideia, impressa em 3D" aqui na página, você pode enviar seu arquivo .STL, .OBJ ou .3MF (ou informar as medidas) e ver a estimativa na hora. Depois é só adicionar na sacola ou mandar direto no nosso WhatsApp.',
  },
  {
    id: 'faq-3',
    question: 'Onde vocês entregam? Atendem fora de São Luís — MA?',
    answer:
      'No momento vendemos e entregamos exclusivamente em São Luís — MA, com opção de retirada combinada ou entrega rápida na Ilha via motoboy com embalagem protegida. Envios para outras cidades do Brasil serão liberados em breve!',
  },
  {
    id: 'faq-4',
    question: 'Qual material escolher para o meu pedido?',
    answer:
      'Para decoração, luminárias e colecionáveis internos, o plástico PLA+ Matte tem o melhor visual fosco. Para suportes de celular, fones ou peças de uso diário, indicamos PETG ou PETG-CF (fibra de carbono). Para esculturas cheias de detalhes, vá de Resina 8K.',
  },
  {
    id: 'faq-5',
    question: 'Como funcionam os descontos no Pix e parcelamento?',
    answer:
      'Pagando no Pix você ganha 5% de desconto automático. Também parcelamos em até 6x sem juros no cartão, com frete grátis em pedidos acima de R$ 249,00.',
  },
];
