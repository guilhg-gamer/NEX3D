/**
 * Configuração central da loja NEX3D — São Luís, Maranhão.
 * Edite os campos abaixo para conectar seu WhatsApp, chave Pix, Instagram e cupons reais.
 */
export const STORE_CONFIG = {
  brandName: 'NEX3D',
  tagline: 'Ideias que ganham forma.',
  description:
    'A NEX3D transforma ideias em objetos por meio da impressão 3D. Produção sob demanda e atendimento exclusivo em São Luís — MA.',
  whatsappNumber: '5598999999999', // Substitua pelo DDD 98 + seu número com 55 na frente
  whatsappDisplay: '(98) 99999-9999',
  instagramHandle: '@nex3d.oficial',
  instagramUrl: 'https://instagram.com/nex3d.oficial',
  /** abre a conversa direta (DM) com a loja: é por aqui que o cliente pede orçamento */
  instagramDmUrl: 'https://ig.me/m/nex3d.oficial',
  /** E-mail de contato da loja. Vazio = não aparece no site. (nex3d.com.br é de outra empresa: não usar.) */
  email: '' as string,
  /** Identificação exigida pelo Decreto 7.962/2013, art. 2º. Campo vazio não aparece no site. */
  company: {
    legalName: '', // razão social (ou nome completo, se pessoa física)
    taxId: '', // CNPJ ou CPF
    address: '', // endereço físico
  } as { legalName: string; taxId: string; address: string },
  location: 'Exclusivo em São Luís — MA · Entrega local e retirada',
  cityShort: 'São Luís — MA',
  pixKey: 'contato@nex3d.com.br',
  pixRecipient: 'NEX3D IMPRESSAO 3D',
  pixCity: 'SAO LUIS',
  infinitePayHandle: 'nex3d_store',
  /**
   * Inauguração: até este instante o site fica no ar só para ver (sem sacola nem pagamento).
   * Horário de São Luís (UTC−3). O servidor (worker/index.js → LAUNCH_AT) usa a mesma data.
   */
  launchAt: '2027-01-05T00:00:00-03:00',
  launchLabel: '05/01/2027',
  pixDiscountRate: 0.05, // 5% de desconto no Pix
  freeShippingThreshold: 249,
  maxInstallments: 6,
  coupons: {
    NEX10: { label: '10% OFF no pedido', discountRate: 0.1, freeShipping: false },
    BEMVINDO: { label: '5% OFF primeira compra', discountRate: 0.05, freeShipping: false },
    FRETEZERO: { label: 'Frete Grátis ativado', discountRate: 0, freeShipping: true },
  } as Record<string, { label: string; discountRate: number; freeShipping: boolean }>,
} as const;
