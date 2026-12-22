import { STORE_CONFIG } from './storeConfig';

/**
 * Textos das páginas legais. Descrevem o que o site FAZ de verdade (worker/index.js,
 * worker/support.js, localStorage do App). Mudou o que o site coleta? Atualize aqui.
 * Dados da empresa: src/data/storeConfig.ts → company.
 */
export type LegalRoute = '/privacidade' | '/termos' | '/cookies' | '/trocas';

export interface LegalSection {
  title: string;
  paragraphs?: string[];
  items?: string[];
  table?: { head: string[]; rows: string[][] };
}

export interface LegalDoc {
  route: LegalRoute;
  label: string;
  title: string;
  intro: string;
  sections: LegalSection[];
}

export const LEGAL_UPDATED_AT = '22/12/2026';

const { brandName, instagramHandle, cityShort } = STORE_CONFIG;
const CHANNELS = `pela Central de suporte do site (para quem tem conta) ou pela mensagem direta do Instagram ${instagramHandle}`;

export const LEGAL_DOCS: LegalDoc[] = [
  {
    route: '/privacidade',
    label: 'Política de Privacidade',
    title: 'Política de Privacidade',
    intro: `Aqui explicamos quais dados pessoais a ${brandName} usa, para quê, com quem compartilha e como você exerce os seus direitos, conforme a Lei Geral de Proteção de Dados (LGPD, Lei nº 13.709/2018).`,
    sections: [
      {
        title: 'Quem é responsável pelos seus dados',
        paragraphs: [
          `A ${brandName}, loja de impressão 3D de ${cityShort}, decide como os dados deste site são usados (é a "controladora"). A identificação completa está no quadro "Quem somos", no fim desta página.`,
        ],
      },
      {
        title: 'Quais dados usamos e por quê',
        table: {
          head: ['Dados', 'Para quê', 'Base legal na LGPD'],
          rows: [
            ['Nome, e-mail e senha', 'Criar e proteger a sua conta. A senha é guardada de forma embaralhada (hash), não em texto aberto.', 'Contrato (art. 7º, V)'],
            ['Telefone, endereço, bairro, cidade e CEP', 'Combinar e fazer a entrega do pedido. Só pedimos na hora da compra e ficam salvos na conta para as próximas.', 'Contrato (art. 7º, V)'],
            ['Itens, valores e situação dos pedidos', 'Produzir, entregar, atender trocas e cumprir obrigações legais.', 'Contrato e obrigação legal (art. 7º, V e II)'],
            ['CPF e dados do pagamento', 'Processar o pagamento. São enviados ao provedor de pagamento; não gravamos o CPF nem o número do cartão no nosso banco de dados.', 'Contrato (art. 7º, V)'],
            ['Favoritos', 'Lembrar as peças que você salvou.', 'Contrato (art. 7º, V)'],
            ['Registro do seu aceite (data e versão dos textos)', 'Comprovar que os termos e esta política foram apresentados.', 'Exercício de direitos (art. 7º, VI)'],
            ['Mensagens enviadas ao suporte', 'Responder e resolver o seu chamado.', 'Contrato e exercício de direitos (art. 7º, V e VI)'],
          ],
        },
        paragraphs: [
          'Não vendemos os seus dados e não usamos este site para publicidade direcionada.',
          'Não pedimos mais a idade no cadastro. Contas criadas até 22/12/2026 podem ter essa informação guardada, e você pode pedir para apagá-la.',
        ],
      },
      {
        title: 'Com quem compartilhamos',
        items: [
          'Cloudflare: hospeda o site e o banco de dados.',
          'Mercado Pago: processa os pagamentos.',
          'Google Fonts: fornece parte das letras do site. Ao carregar a página, o seu navegador informa o endereço IP ao Google.',
          'Entregador: recebe o nome, o endereço e o telefone necessários para a entrega.',
          'Instagram: se você falar conosco por lá, a conversa também segue as regras da própria plataforma.',
          'Autoridades públicas, quando a lei ou uma ordem válida exigir.',
        ],
        paragraphs: ['Alguns desses serviços podem guardar ou processar dados fora do Brasil.'],
      },
      {
        title: 'Por quanto tempo guardamos',
        items: [
          'Dados da conta: enquanto a conta existir ou até você pedir a exclusão.',
          'Acesso à conta (login): a sessão vence em até 30 dias.',
          'Pedidos, pagamentos e atendimentos: pelo tempo necessário para cumprir obrigações legais e para a defesa de direitos, mesmo após o fim da conta.',
        ],
      },
      {
        title: 'Os seus direitos',
        paragraphs: [
          'Você pode, a qualquer momento, pedir (art. 18 da LGPD):',
        ],
        items: [
          'a confirmação de que usamos os seus dados e o acesso a eles;',
          'a correção de dados incompletos, errados ou desatualizados;',
          'a anonimização, o bloqueio ou a eliminação do que for desnecessário ou irregular;',
          'a portabilidade dos dados;',
          'a informação sobre com quem compartilhamos;',
          'a eliminação dos dados tratados com o seu consentimento, a informação sobre a possibilidade de não consentir e a revogação do consentimento, quando ele for a base usada;',
          'a oposição a um uso que descumpra a lei.',
        ],
      },
      {
        title: 'Como fazer um pedido sobre os seus dados',
        paragraphs: [
          `Fale conosco ${CHANNELS}. Podemos pedir uma confirmação de identidade, para não entregar os seus dados a outra pessoa. Você também pode reclamar à Agência Nacional de Proteção de Dados (ANPD).`,
        ],
      },
      {
        title: 'Crianças e adolescentes',
        paragraphs: [
          'O cadastro não é destinado a menores de 12 anos. Adolescentes devem usar o site e comprar com a participação do pai, da mãe ou do responsável legal. Se você souber que uma criança nos enviou dados, avise para que possamos apagá-los.',
        ],
      },
      {
        title: 'Segurança',
        paragraphs: [
          'Usamos conexão criptografada (HTTPS), senha embaralhada e acesso da equipe por login próprio, com permissões por função. Nenhum sistema é totalmente imune a falhas. Se houver um incidente que possa causar risco ou dano relevante, comunicaremos os afetados e a ANPD, como manda a lei.',
        ],
      },
      {
        title: 'Mudanças nesta política',
        paragraphs: ['Se mudarmos a forma de usar os seus dados, atualizamos esta página e a data que aparece no topo.'],
      },
    ],
  },
  {
    route: '/termos',
    label: 'Termos de Uso',
    title: 'Termos de Uso',
    intro: `Estas são as regras para usar o site e comprar na ${brandName}. Elas não diminuem nenhum direito que o Código de Defesa do Consumidor garante a você.`,
    sections: [
      {
        title: 'O que oferecemos',
        paragraphs: [
          `Peças impressas em 3D, de catálogo ou sob medida, com venda e entrega em ${cityShort}. As compras pelo site abrem em ${STORE_CONFIG.launchLabel}; até lá, o site serve para conhecer as peças.`,
        ],
      },
      {
        title: 'A sua conta',
        items: [
          'Informe dados verdadeiros e mantenha-os atualizados.',
          'Guarde a sua senha e avise se desconfiar de uso indevido.',
          'Menores de 18 anos devem comprar com a participação do responsável legal.',
        ],
      },
      {
        title: 'Produtos e imagens',
        paragraphs: [
          'Cada peça é feita camada por camada, por isso pode ter linhas finas de impressão e pequenas variações de cor. As cores também mudam conforme a tela do aparelho. Medidas, material e peso aproximado estão na ficha de cada peça.',
          'Isso não afasta o seu direito de reclamar se a peça vier com defeito ou diferente do anunciado.',
        ],
      },
      {
        title: 'Preço, frete e pagamento',
        items: [
          'Preço, descontos, frete e total aparecem antes de você confirmar a compra.',
          'As formas de pagamento disponíveis e as parcelas são mostradas na página de pagamento.',
          'O tempo para pagar é informado na página de pagamento. Se ele acabar sem a confirmação, o pedido é cancelado e você pode fazer outro.',
          'Cupons valem nas condições informadas no site.',
        ],
      },
      {
        title: 'Produção e entrega',
        paragraphs: [
          'O prazo de produção está na ficha da peça e o de entrega ou retirada aparece ao informar o CEP. Se não cumprirmos o prazo, você pode exigir a entrega, aceitar algo equivalente ou cancelar e receber o dinheiro de volta (art. 35 do Código de Defesa do Consumidor).',
        ],
      },
      {
        title: 'Peças sob medida',
        items: [
          'O orçamento é combinado por mensagem, com valor, material e prazo, antes de começarmos.',
          'Ao enviar uma imagem ou um arquivo 3D, você declara que pode usá-lo e autoriza o uso somente para produzir o seu pedido.',
          'Podemos recusar pedidos ilegais, perigosos ou que copiem criação, marca ou personagem de outra pessoa sem autorização.',
        ],
      },
      {
        title: 'Cancelamento, troca e reembolso',
        paragraphs: ['As regras estão na página Trocas e Reembolso, que faz parte destes termos.'],
      },
      {
        title: 'Uso do site',
        paragraphs: [
          `Não é permitido tentar invadir o site, usar a conta de outra pessoa ou fazer compras fraudulentas. A marca, os textos e as imagens próprios da ${brandName} não podem ser usados comercialmente sem autorização.`,
        ],
      },
      {
        title: 'Lei e solução de problemas',
        paragraphs: [
          `Vale a lei brasileira. Fale primeiro conosco ${CHANNELS}. Se não resolvermos, você pode procurar o Procon ou a Justiça, inclusive no lugar onde mora.`,
        ],
      },
    ],
  },
  {
    route: '/cookies',
    label: 'Política de Cookies',
    title: 'Política de Cookies',
    intro: 'Cookies e memória do navegador são pequenas informações guardadas no seu aparelho. Usamos somente o necessário para a loja funcionar.',
    sections: [
      {
        title: 'O que este site guarda',
        table: {
          head: ['Nome', 'Para que serve', 'Duração'],
          rows: [
            ['nex3d_session (cookie)', 'Manter você conectado à sua conta.', 'Até 30 dias ou até sair da conta'],
            ['nex3d_cart_v1', 'Lembrar os itens da sacola.', 'Até você limpar o navegador'],
            ['nex3d_wishlist_v1', 'Lembrar os favoritos.', 'Até você limpar o navegador'],
            ['nex3d_welcome_coupon_v1', 'Não repetir o aviso do cupom que você já fechou.', 'Até você limpar o navegador'],
            ['nex3d_launch_notice_closed', 'Não repetir o aviso de inauguração.', 'Até fechar a aba'],
            ['nex3d_post_auth_checkout, nex3d_after_auth e nex3d_pending_order', 'Levar você de volta ao ponto certo da compra ou do suporte.', 'Até concluir a etapa ou fechar a aba'],
          ],
        },
        paragraphs: ['A área interna da equipe usa um cookie de login próprio (nex3d_staff), que não é colocado no aparelho dos clientes.'],
      },
      {
        title: 'O que não usamos',
        paragraphs: ['Não usamos ferramentas de estatística de visitas, pixel de anúncios nem cookies de publicidade próprios.'],
      },
      {
        title: 'Serviços de outras empresas',
        items: [
          'Mercado Pago: carregado na página de pagamento. Pode usar cookies e dados do aparelho para processar a compra e evitar fraudes, conforme a política dele.',
          'Google Fonts: entrega parte das letras do site e recebe o endereço IP do seu navegador.',
          'Cloudflare: hospeda o site e pode usar cookies técnicos de segurança.',
          'Instagram: só é acessado se você tocar em um link para lá.',
        ],
      },
      {
        title: 'Por que não há um aviso pedindo aceite',
        paragraphs: [
          'O que guardamos por conta própria é necessário para funções que você pede, como entrar na conta e montar a sacola. Se um dia usarmos estatística ou anúncios, pediremos a sua escolha antes de ativar.',
        ],
      },
      {
        title: 'Como apagar ou bloquear',
        paragraphs: [
          'Nas configurações do navegador, você pode apagar ou bloquear os dados deste site. Sem eles, a sacola é esvaziada e o login deixa de funcionar.',
        ],
      },
    ],
  },
  {
    route: '/trocas',
    label: 'Trocas e Reembolso',
    title: 'Trocas e Reembolso',
    intro: 'Comprou e mudou de ideia, ou a peça chegou com problema? Veja os seus direitos e como pedir. Esta política segue o Código de Defesa do Consumidor (CDC, Lei nº 8.078/1990) e o Decreto nº 7.962/2013.',
    sections: [
      {
        title: 'Desistiu da compra: 7 dias',
        items: [
          'Você pode desistir em até 7 dias depois de receber a peça, sem precisar explicar o motivo (art. 49 do CDC). Também pode desistir antes de receber.',
          'Devolvemos todo o valor pago, inclusive o frete da entrega, com correção monetária.',
          'O custo da devolução é nosso. Combinamos a retirada ou a entrega da peça com você.',
          'Pedimos que a peça volte sem sinais de uso e, se possível, na embalagem original. Abrir e conferir a peça não tira o seu direito.',
        ],
      },
      {
        title: 'Peça com defeito, quebrada ou diferente do pedido',
        items: [
          'Avise assim que perceber. Para produtos duráveis, o prazo legal para reclamar de um defeito fácil de notar é de 90 dias a partir da entrega (art. 26 do CDC). Se o defeito estava escondido, o prazo começa quando ele aparece.',
          'Temos até 30 dias para resolver. Se não resolvermos, você escolhe: outra peça igual em perfeitas condições, o dinheiro de volta com correção ou um desconto proporcional (art. 18 do CDC).',
          'Peça que quebrou no transporte ou veio errada é responsabilidade nossa, sem custo para você.',
        ],
      },
      {
        title: 'Peças sob medida',
        paragraphs: [
          'Peças sob medida também têm garantia contra defeito e contra diferença do que foi combinado. Quer desistir de um pedido sob medida? Fale conosco o quanto antes e analisaremos o pedido conforme a lei.',
        ],
      },
      {
        title: 'Como pedir',
        items: [
          `Fale conosco ${CHANNELS}.`,
          'Informe o número do pedido e se é desistência ou problema na peça. Em caso de defeito, fotos ajudam, mas a falta delas não impede o pedido.',
          'Confirmamos o recebimento da sua mensagem e respondemos em até 5 dias.',
        ],
      },
      {
        title: 'Como o dinheiro volta',
        items: [
          'Pix ou boleto: devolvemos por Pix ou em conta indicada por você, assim que a desistência ou o reembolso for confirmado.',
          'Cartão: avisamos imediatamente a empresa de pagamento para estornar ou não lançar a cobrança. A data em que o valor aparece na fatura depende da administradora do cartão.',
        ],
      },
    ],
  },
];

export function isLegalRoute(path: string): path is LegalRoute {
  return LEGAL_DOCS.some((d) => d.route === path);
}
