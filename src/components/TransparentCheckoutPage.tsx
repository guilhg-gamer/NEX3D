import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Ban,
  Barcode,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  Copy,
  CreditCard,
  ExternalLink,
  Landmark,
  Loader2,
  Lock,
  MessageCircle,
  Package,
  QrCode,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Wallet,
} from 'lucide-react';
import { STORE_CONFIG } from '../data/storeConfig';
import { hapticTap, spawnGlassRipple } from '../hooks/useAndroidUX';
import { LegalNote, PrivacyLink, TermsLink } from './LegalConsent';
import { api, type OrderRecord, type UserProfile } from '../services/api';
import type { CartItem, ShippingOption } from '../types';
import {
  buildWhatsAppUrl,
  formatBRL,
  formatCountdown,
  getOrderExpiresAtMs,
  getPixPrice,
  parseOrderUtcMs,
} from '../utils/format';

export interface TransparentCheckoutSummary {
  subtotal: number;
  couponCode: string | null;
  couponDiscount: number;
  shipping: ShippingOption | null;
  cep: string;
  total: number;
}

interface TransparentCheckoutPageProps {
  user: UserProfile | null;
  items: CartItem[];
  summary: TransparentCheckoutSummary;
  resumeOrderCode?: string | null;
  onBackToStore: () => void;
  onGoToOrders: () => void;
  onReorderItems: (items: CartItem[]) => void;
  onPaymentApproved: (orderCode: string) => void;
  onNotify: (msg: string) => void;
}

type PaymentTab = 'pix' | 'credit' | 'debit' | 'ticket' | 'wallet';

declare global {
  interface Window {
    MercadoPago?: new (publicKey: string, options?: { locale?: string }) => {
      bricks: () => {
        create: (
          brickType: string,
          containerId: string,
          settings: Record<string, unknown>
        ) => Promise<{ unmount: () => void | Promise<void> }>;
      };
    };
  }
}

function loadMercadoPagoSdk(): Promise<void> {
  return new Promise((resolve, reject) => {
    if (window.MercadoPago) return resolve();
    const existing = document.querySelector('script[data-mp-sdk="true"]');
    if (existing) {
      existing.addEventListener('load', () => resolve());
      existing.addEventListener('error', () => reject(new Error('Falha ao carregar SDK Mercado Pago.')));
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://sdk.mercadopago.com/js/v2';
    script.async = true;
    script.setAttribute('data-mp-sdk', 'true');
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('Falha ao carregar SDK Mercado Pago.'));
    document.head.appendChild(script);
  });
}

function formatCardNumber(raw: string) {
  return raw
    .replace(/\D/g, '')
    .slice(0, 16)
    .replace(/(\d{4})(?=\d)/g, '$1 ');
}

function formatExpiry(raw: string) {
  const d = raw.replace(/\D/g, '').slice(0, 4);
  if (d.length <= 2) return d;
  return `${d.slice(0, 2)}/${d.slice(2)}`;
}

function formatCpf(raw: string) {
  const d = raw.replace(/\D/g, '').slice(0, 11);
  if (d.length <= 3) return d;
  if (d.length <= 6) return `${d.slice(0, 3)}.${d.slice(3)}`;
  if (d.length <= 9) return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6)}`;
  return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`;
}

function detectBrand(cardDigits: string) {
  if (/^4/.test(cardDigits)) return 'VISA';
  if (/^(5[1-5]|2[2-7])/.test(cardDigits)) return 'MASTERCARD';
  if (/^(4011|4312|4389|4514|4576|5041|5066|509|6277|6362|6363|650|6516|6550)/.test(cardDigits)) {
    return 'ELO';
  }
  if (/^3[47]/.test(cardDigits)) return 'AMEX';
  return 'CARTÃO';
}

export function TransparentCheckoutPage({
  user,
  items,
  summary,
  resumeOrderCode = null,
  onBackToStore,
  onGoToOrders,
  onReorderItems,
  onPaymentApproved,
  onNotify,
}: TransparentCheckoutPageProps) {
  const [tab, setTab] = useState<PaymentTab>('pix');
  const [mpConfig, setMpConfig] = useState<{
    configured: boolean;
    publicKey: string | null;
  } | null>(null);

  // Estado Pix transparente
  const [pixLoading, setPixLoading] = useState(false);
  const [pixData, setPixData] = useState<{
    orderCode: string;
    qrCode: string;
    qrCodeBase64: string;
    demo: boolean;
    total: number;
  } | null>(null);
  const [confirmingDemo, setConfirmingDemo] = useState(false);

  // Estado Cartão (Crédito / Débito)
  const [cardNumber, setCardNumber] = useState('');
  const [cardHolder, setCardHolder] = useState(user?.name || '');
  const [cardExpiry, setCardExpiry] = useState('');
  const [cardCvv, setCardCvv] = useState('');
  const [cardCpf, setCardCpf] = useState('');
  const [installments, setInstallments] = useState(1);
  const [cardSubmitting, setCardSubmitting] = useState(false);
  const [brickLoading, setBrickLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Estado Boleto Bancário
  const [ticketData, setTicketData] = useState<{
    orderCode: string;
    barcode: string;
    ticketUrl: string;
    expiresAt: string | null;
    demo: boolean;
    total: number;
  } | null>(null);
  const [ticketSubmitting, setTicketSubmitting] = useState(false);

  // Estado Carteira Mercado Pago (Saldo / Débito / Cartões salvos / Linha de Crédito)
  const [walletLoading, setWalletLoading] = useState(false);
  const [walletData, setWalletData] = useState<{
    orderCode: string;
    preferenceId: string;
    initPoint: string;
    demo: boolean;
  } | null>(null);

  const [resuming, setResuming] = useState(Boolean(resumeOrderCode));
  const [resumeLoaded, setResumeLoaded] = useState(!resumeOrderCode);
  const [resumedOrder, setResumedOrder] = useState<OrderRecord | null>(null);
  const [resumeError, setResumeError] = useState<string | null>(null);
  const [activeOrderCode, setActiveOrderCode] = useState<string | null>(resumeOrderCode);
  const [expiresAtMs, setExpiresAtMs] = useState<number>(0);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [orderCanceled, setOrderCanceled] = useState(false);

  const brickControllerRef = useRef<{ unmount: () => void | Promise<void> } | null>(null);
  const brickOpRef = useRef<Promise<void>>(Promise.resolve());
  const walletControllerRef = useRef<{ unmount: () => void | Promise<void> } | null>(null);
  const pixRequestedRef = useRef(false);
  const walletRequestedRef = useRef(false);
  const expireNotifiedRef = useRef(false);
  const onPaymentApprovedRef = useRef(onPaymentApproved);
  const onNotifyRef = useRef(onNotify);
  useEffect(() => {
    onPaymentApprovedRef.current = onPaymentApproved;
  }, [onPaymentApproved]);
  useEffect(() => {
    onNotifyRef.current = onNotify;
  }, [onNotify]);

  const activeItems = useMemo(
    () => (resumedOrder ? resumedOrder.items : items),
    [resumedOrder, items]
  );

  const activeSummary = useMemo<TransparentCheckoutSummary>(() => {
    if (!resumedOrder) return summary;
    const isPix = resumedOrder.paymentMethod === 'pix';
    const estCouponDiscount = isPix
      ? Math.max(0, Number((resumedOrder.discount - resumedOrder.subtotal * STORE_CONFIG.pixDiscountRate).toFixed(2)))
      : Math.max(0, resumedOrder.discount);
    return {
      subtotal: resumedOrder.subtotal,
      couponCode: null,
      couponDiscount: estCouponDiscount,
      shipping:
        resumedOrder.shipping > 0
          ? {
              id: 'local',
              label: 'Entrega Local São Luís',
              carrier: 'Motoboy',
              eta: 'Mesmo dia',
              price: resumedOrder.shipping,
            }
          : null,
      cep: resumedOrder.cep || '',
      total: Math.max(0, resumedOrder.subtotal - estCouponDiscount + resumedOrder.shipping),
    };
  }, [resumedOrder, summary]);

  const discountedSub = Math.max(0, activeSummary.subtotal - activeSummary.couponDiscount);
  const shippingCost = activeSummary.shipping?.price ?? 0;
  const cardTotal = Number((discountedSub + shippingCost).toFixed(2));
  const pixTotal =
    resumedOrder && resumedOrder.paymentMethod === 'pix'
      ? Number(resumedOrder.total.toFixed(2))
      : Number((getPixPrice(discountedSub) + shippingCost).toFixed(2));
  const activeTotal = tab === 'pix' ? pixTotal : cardTotal;
  const remainingSec =
    expiresAtMs > 0 && !orderCanceled ? Math.max(0, Math.ceil((expiresAtMs - nowMs) / 1000)) : 0;

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    api
      .getPaymentConfig()
      .then((cfg) => setMpConfig({ configured: cfg.configured, publicKey: cfg.publicKey }))
      .catch(() => setMpConfig({ configured: false, publicKey: null }));
  }, []);

  // Quando abre /pagamento?pedido=NX-..., carrega e valida o pedido em andamento
  useEffect(() => {
    if (!resumeOrderCode) {
      setResuming(false);
      setResumeLoaded(true);
      return;
    }
    let active = true;
    setResuming(true);
    setResumeError(null);
    api
      .getOrderByCode(resumeOrderCode)
      .then((res) => {
        if (!active) return;
        const ord = res.order;
        setResumedOrder(ord);
        setActiveOrderCode(ord.orderCode);
        if (ord.paymentStatus === 'paid') {
          onPaymentApprovedRef.current(ord.orderCode);
          return;
        }
        const expMs = getOrderExpiresAtMs(ord);
        if (ord.paymentStatus === 'canceled' || (expMs > 0 && expMs <= Date.now())) {
          setOrderCanceled(true);
          setExpiresAtMs(0);
          return;
        }
        if (expMs > 0) setExpiresAtMs(expMs);
        sessionStorage.setItem('nex3d_pending_order', ord.orderCode);
        if (ord.paymentMethod === 'pix' && ord.pixQrCode) {
          pixRequestedRef.current = true;
          setPixData({
            orderCode: ord.orderCode,
            qrCode: ord.pixQrCode,
            qrCodeBase64: ord.pixQrBase64 || '',
            demo: String(ord.mpPaymentId || '').startsWith('DEMO-'),
            total: ord.total,
          });
          setTab('pix');
        } else if (ord.paymentMethod === 'ticket' && ord.pixQrCode) {
          setTicketData({
            orderCode: ord.orderCode,
            barcode: ord.pixQrCode,
            ticketUrl: ord.receiptUrl || '',
            expiresAt: ord.expiresAt || null,
            demo: String(ord.mpPaymentId || '').startsWith('DEMO-'),
            total: ord.total,
          });
          setTab('ticket');
        } else if (ord.paymentMethod === 'credit_card') {
          setTab('credit');
        } else if (ord.paymentMethod === 'debit_card' || ord.paymentMethod === 'prepaid_card') {
          setTab('debit');
        } else if (ord.paymentMethod === 'mercadopago' || ord.paymentMethod === 'account_money') {
          setTab('wallet');
        }
      })
      .catch((err) => {
        if (!active) return;
        setResumeError(err instanceof Error ? err.message : 'Não foi possível carregar este pedido.');
      })
      .finally(() => {
        if (active) {
          setResuming(false);
          setResumeLoaded(true);
        }
      });
    return () => {
      active = false;
    };
  }, [resumeOrderCode]);

  // Cronômetro regressivo de 5 minutos ao vivo
  useEffect(() => {
    if (expiresAtMs <= 0 || orderCanceled) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [expiresAtMs, orderCanceled]);

  // Cancela automaticamente assim que o relógio bate 00:00
  useEffect(() => {
    if (expiresAtMs <= 0 || orderCanceled || nowMs < expiresAtMs) return;
    setOrderCanceled(true);
    sessionStorage.removeItem('nex3d_pending_order');
    if (activeOrderCode && !expireNotifiedRef.current) {
      expireNotifiedRef.current = true;
      api.checkMpPaymentStatus(activeOrderCode).catch(() => {});
    }
  }, [expiresAtMs, nowMs, orderCanceled, activeOrderCode]);

  // Gera o QR Code Pix automaticamente assim que abre na aba Pix!
  const generatePix = useCallback(async () => {
    if (activeItems.length === 0 || orderCanceled) return;
    setErrorMsg(null);
    setPixLoading(true);
    try {
      const res = await api.createMpPixPayment({
        resumeOrderCode: activeOrderCode || undefined,
        cep: activeSummary.cep,
        subtotal: activeSummary.subtotal,
        discount: activeSummary.couponDiscount + discountedSub * STORE_CONFIG.pixDiscountRate,
        shipping: shippingCost,
        total: pixTotal,
        items: activeItems,
      });
      sessionStorage.setItem('nex3d_pending_order', res.orderCode);
      setActiveOrderCode(res.orderCode);
      if (res.expiresAt) {
        const ms = parseOrderUtcMs(res.expiresAt);
        if (ms > 0) setExpiresAtMs(ms);
      } else {
        setExpiresAtMs(Date.now() + 5 * 60 * 1000);
      }
      setPixData({
        orderCode: res.orderCode,
        qrCode: res.qrCode,
        qrCodeBase64: res.qrCodeBase64,
        demo: res.demo,
        total: res.total,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao gerar código Pix.';
      if (msg.toLowerCase().includes('cancelado')) {
        setOrderCanceled(true);
      }
      setErrorMsg(msg);
    } finally {
      setPixLoading(false);
    }
  }, [activeItems, activeSummary, activeOrderCode, discountedSub, shippingCost, pixTotal, orderCanceled]);

  useEffect(() => {
    if (
      resumeLoaded &&
      !orderCanceled &&
      !resumeError &&
      tab === 'pix' &&
      !pixData &&
      !pixLoading &&
      !pixRequestedRef.current &&
      activeItems.length > 0 &&
      mpConfig !== null
    ) {
      pixRequestedRef.current = true;
      generatePix();
    }
  }, [resumeLoaded, orderCanceled, resumeError, tab, pixData, pixLoading, activeItems.length, mpConfig, generatePix]);

  // Polling automático de confirmação Pix a cada 3 segundos
  useEffect(() => {
    if (tab !== 'pix' || !pixData || orderCanceled) return;
    let cancelled = false;
    const interval = window.setInterval(async () => {
      if (cancelled) return;
      try {
        const st = await api.checkMpPaymentStatus(pixData.orderCode);
        if (st.canceled && !cancelled) {
          window.clearInterval(interval);
          setOrderCanceled(true);
          sessionStorage.removeItem('nex3d_pending_order');
          return;
        }
        if (st.paid && !cancelled) {
          window.clearInterval(interval);
          hapticTap([14, 28, 18, 28, 22]);
          onPaymentApprovedRef.current(pixData.orderCode);
        }
      } catch {
        // continua tentando
      }
    }, 3000);
    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, [tab, pixData, orderCanceled]);

  // Monta o Card Payment Brick (Crédito ou Débito/Pré-pago, sem seletor genérico "Cartão de crédito")
  // ou o Payment Brick (Boleto) do Mercado Pago, serializando unmount/create para evitar "Brick already initialized".
  useEffect(() => {
    const isCardTab = tab === 'credit' || tab === 'debit';
    const isBrickTab = isCardTab || (tab === 'ticket' && !ticketData);
    if (!resumeLoaded || orderCanceled || !isBrickTab || !mpConfig?.configured || !mpConfig.publicKey) {
      return;
    }

    let active = true;
    setBrickLoading(true);
    setErrorMsg(null);

    const containerId = `mp-payment-brick-${tab}`;
    const userNameParts = (user?.name || '').trim().split(/\s+/);
    const payerFirstName = userNameParts[0] || undefined;
    const payerLastName = userNameParts.slice(1).join(' ') || undefined;
    const publicKey = mpConfig.publicKey;
    const currentTab = tab;

    const brickStyle = {
      theme: 'dark',
      customVariables: {
        baseColor: '#0066FF',
        formBackgroundColor: '#0D1426',
        inputBackgroundColor: '#0A0F1E',
        textPrimaryColor: '#F8FAFC',
        textSecondaryColor: '#9EB0CF',
        borderRadiusMedium: '12px',
      },
    };

    const mountTask = async () => {
      if (brickControllerRef.current) {
        const prev = brickControllerRef.current;
        brickControllerRef.current = null;
        try {
          await prev.unmount();
        } catch {
          // ignora erro ao desmontar instância anterior
        }
      }
      if (!active) return;

      await loadMercadoPagoSdk();
      if (!active || !window.MercadoPago) return;

      const container = document.getElementById(containerId);
      if (!container) return;
      container.innerHTML = '';

      const mp = new window.MercadoPago(publicKey, { locale: 'pt-BR' });
      const bricksBuilder = mp.bricks();

      const brickType = isCardTab ? 'cardPayment' : 'payment';
      const settings: Record<string, unknown> = isCardTab
        ? {
            initialization: {
              amount: cardTotal,
              payer: {
                email: user?.email || 'pedido@nex3d.com.br',
              },
            },
            customization: {
              visual: {
                hideFormTitle: true,
                style: brickStyle,
                texts:
                  currentTab === 'debit'
                    ? {
                        formTitle: 'Cartão de débito ou pré-pago',
                        formSubmit: 'Pagar no débito',
                      }
                    : {
                        formTitle: 'Cartão de crédito',
                        formSubmit: 'Pagar no crédito',
                      },
              },
              paymentMethods:
                currentTab === 'debit'
                  ? {
                      minInstallments: 1,
                      maxInstallments: 1,
                      types: {
                        excluded: ['credit_card'],
                      },
                    }
                  : {
                      maxInstallments: STORE_CONFIG.maxInstallments,
                      types: {
                        excluded: ['debit_card'],
                      },
                    },
            },
            callbacks: {
              onReady: () => {
                if (active) setBrickLoading(false);
              },
              onSubmit: async (raw: Record<string, unknown>) => {
                setErrorMsg(null);
                const formData = (
                  raw && typeof raw === 'object' && 'formData' in raw && raw.formData
                    ? raw.formData
                    : raw
                ) as Record<string, unknown>;
                const paymentType = String(
                  formData.payment_type_id ||
                    (raw && typeof raw === 'object' && 'selectedPaymentMethod' in raw
                      ? raw.selectedPaymentMethod
                      : '') ||
                    ''
                );

                if (currentTab === 'debit' && paymentType === 'credit_card') {
                  const msg = 'Este cartão é de crédito. Troque para a aba Crédito para pagar com ele.';
                  setErrorMsg(msg);
                  throw new Error(msg);
                }

                const resolvedCardType: 'credit' | 'debit' | 'prepaid' =
                  paymentType === 'prepaid_card'
                    ? 'prepaid'
                    : paymentType === 'debit_card'
                    ? 'debit'
                    : currentTab === 'debit'
                    ? 'debit'
                    : 'credit';

                try {
                  const res = await api.createMpCardPayment({
                    resumeOrderCode: activeOrderCode || undefined,
                    cardType: resolvedCardType,
                    token: String(formData.token || ''),
                    payment_method_id: String(formData.payment_method_id || ''),
                    issuer_id: formData.issuer_id as string | number | undefined,
                    installments:
                      resolvedCardType === 'credit' ? Number(formData.installments || 1) : 1,
                    payer: formData.payer as
                      | { email?: string; identification?: { type: string; number: string } }
                      | undefined,
                    cep: activeSummary.cep,
                    subtotal: activeSummary.subtotal,
                    discount: activeSummary.couponDiscount,
                    shipping: shippingCost,
                    total: cardTotal,
                    items: activeItems,
                  });
                  sessionStorage.setItem('nex3d_pending_order', res.orderCode);
                  hapticTap([14, 28, 18]);
                  onPaymentApprovedRef.current(res.orderCode);
                } catch (err) {
                  const msg =
                    err instanceof Error ? err.message : 'Não foi possível concluir o pagamento.';
                  setErrorMsg(msg);
                  throw err;
                }
              },
              onError: (err: unknown) => {
                console.error('[MP Card Brick Error]', err);
                if (!active) return;
                setBrickLoading(false);
                const errObj = err as { type?: string; message?: string; cause?: string } | null;
                if (errObj?.type === 'critical') {
                  setErrorMsg(
                    errObj.message ||
                      'Não foi possível carregar o formulário de cartão. Tente outra aba ou recarregue.'
                  );
                }
              },
            },
          }
        : {
            initialization: {
              amount: cardTotal,
              payer: {
                email: user?.email || 'pedido@nex3d.com.br',
                ...(payerFirstName ? { firstName: payerFirstName } : {}),
                ...(payerLastName ? { lastName: payerLastName } : {}),
                ...(user?.cep
                  ? {
                      address: {
                        zipCode: user.cep.replace(/\D/g, ''),
                        neighborhood: user.neighborhood || undefined,
                        city: 'São Luís',
                        federalUnit: 'MA',
                      },
                    }
                  : {}),
              },
            },
            customization: {
              visual: {
                hideFormTitle: true,
                style: brickStyle,
                texts: { formTitle: 'Boleto bancário', formSubmit: 'Gerar boleto bancário' },
              },
              paymentMethods: {
                ticket: 'all',
              },
            },
            callbacks: {
              onReady: () => {
                if (active) setBrickLoading(false);
              },
              onSubmit: async ({ formData }: { formData: Record<string, unknown> }) => {
                setErrorMsg(null);
                try {
                  const res = await api.createMpTicketPayment({
                    resumeOrderCode: activeOrderCode || undefined,
                    payment_method_id: String(formData.payment_method_id || 'bolbradesco'),
                    payer: formData.payer as {
                      email?: string;
                      first_name?: string;
                      last_name?: string;
                      identification?: { type: string; number: string };
                      address?: {
                        zip_code?: string;
                        street_name?: string;
                        street_number?: string;
                        neighborhood?: string;
                        city?: string;
                        federal_unit?: string;
                      };
                    },
                    cep: activeSummary.cep,
                    subtotal: activeSummary.subtotal,
                    discount: activeSummary.couponDiscount,
                    shipping: shippingCost,
                    total: cardTotal,
                    items: activeItems,
                  });
                  sessionStorage.setItem('nex3d_pending_order', res.orderCode);
                  setActiveOrderCode(res.orderCode);
                  if (res.expiresAt) {
                    const ms = parseOrderUtcMs(res.expiresAt);
                    if (ms > 0) setExpiresAtMs(ms);
                  } else {
                    setExpiresAtMs(Date.now() + 5 * 60 * 1000);
                  }
                  setTicketData({
                    orderCode: res.orderCode,
                    barcode: res.barcode,
                    ticketUrl: res.ticketUrl,
                    expiresAt: res.expiresAt,
                    demo: res.demo,
                    total: res.total,
                  });
                  hapticTap([14, 24, 14]);
                  onNotifyRef.current('Boleto gerado! Copie o código de barras ou abra o PDF.');
                } catch (err) {
                  const msg =
                    err instanceof Error ? err.message : 'Não foi possível gerar o boleto.';
                  setErrorMsg(msg);
                  throw err;
                }
              },
              onError: (err: unknown) => {
                console.error('[MP Ticket Brick Error]', err);
                if (!active) return;
                setBrickLoading(false);
                const errObj = err as { type?: string; message?: string } | null;
                if (errObj?.type === 'critical') {
                  setErrorMsg(
                    errObj.message ||
                      'Não foi possível carregar o boleto. Tente outra aba ou recarregue.'
                  );
                }
              },
            },
          };

      const controller = await bricksBuilder.create(brickType, containerId, settings);
      if (active) {
        brickControllerRef.current = controller;
      } else {
        try {
          await controller.unmount();
        } catch {
          // ignora
        }
      }
    };

    brickOpRef.current = brickOpRef.current
      .then(mountTask)
      .catch((err) => {
        if (active) {
          setBrickLoading(false);
          setErrorMsg(
            err instanceof Error ? err.message : 'Erro ao carregar formulário de pagamento.'
          );
        }
      });

    return () => {
      active = false;
      const ctrl = brickControllerRef.current;
      if (ctrl) {
        brickControllerRef.current = null;
        brickOpRef.current = brickOpRef.current.then(async () => {
          try {
            await ctrl.unmount();
          } catch {
            // ignora
          }
        });
      }
    };
  }, [tab, ticketData, mpConfig, cardTotal, user, activeSummary, shippingCost, activeItems, activeOrderCode, resumeLoaded, orderCanceled]);

  // Cria a preferência e monta o Wallet Brick quando o cliente abre a aba Mercado Pago
  const prepareWallet = useCallback(async () => {
    if (activeItems.length === 0 || orderCanceled) return;
    setErrorMsg(null);
    setWalletLoading(true);
    try {
      const res = await api.createMpPreference({
        resumeOrderCode: activeOrderCode || undefined,
        cep: activeSummary.cep,
        subtotal: activeSummary.subtotal,
        discount: activeSummary.couponDiscount,
        shipping: shippingCost,
        total: cardTotal,
        items: activeItems,
      });
      sessionStorage.setItem('nex3d_pending_order', res.orderCode);
      setActiveOrderCode(res.orderCode);
      if (res.expiresAt) {
        const ms = parseOrderUtcMs(res.expiresAt);
        if (ms > 0) setExpiresAtMs(ms);
      } else {
        setExpiresAtMs(Date.now() + 5 * 60 * 1000);
      }
      setWalletData({
        orderCode: res.orderCode,
        preferenceId: res.preferenceId,
        initPoint: res.initPoint,
        demo: res.demo,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao preparar Mercado Pago.';
      if (msg.toLowerCase().includes('cancelado')) setOrderCanceled(true);
      setErrorMsg(msg);
    } finally {
      setWalletLoading(false);
    }
  }, [activeItems, activeSummary, activeOrderCode, shippingCost, cardTotal, orderCanceled]);

  useEffect(() => {
    if (
      resumeLoaded &&
      !orderCanceled &&
      tab === 'wallet' &&
      !walletData &&
      !walletLoading &&
      !walletRequestedRef.current &&
      activeItems.length > 0 &&
      mpConfig !== null
    ) {
      walletRequestedRef.current = true;
      prepareWallet();
    }
  }, [resumeLoaded, orderCanceled, tab, walletData, walletLoading, activeItems.length, mpConfig, prepareWallet]);

  useEffect(() => {
    if (
      tab !== 'wallet' ||
      !walletData ||
      walletData.demo ||
      !mpConfig?.configured ||
      !mpConfig.publicKey
    ) {
      return;
    }
    let active = true;
    loadMercadoPagoSdk()
      .then(async () => {
        if (!active || !window.MercadoPago || !mpConfig.publicKey) return;
        const container = document.getElementById('mp-wallet-brick');
        if (container) container.innerHTML = '';
        const mp = new window.MercadoPago(mpConfig.publicKey, { locale: 'pt-BR' });
        const controller = await mp.bricks().create('wallet', 'mp-wallet-brick', {
          initialization: {
            preferenceId: walletData.preferenceId,
            redirectMode: 'self',
          },
        });
        if (active) walletControllerRef.current = controller;
        else controller.unmount();
      })
      .catch(() => {
        // botão direto de fallback continua visível
      });
    return () => {
      active = false;
      if (walletControllerRef.current) {
        try {
          walletControllerRef.current.unmount();
        } catch {
          // ignora
        }
        walletControllerRef.current = null;
      }
    };
  }, [tab, walletData, mpConfig]);

  async function handleCopyText(text: string, successMsg: string) {
    if (!text) return;
    hapticTap(10);
    try {
      await navigator.clipboard.writeText(text);
      onNotify(successMsg);
    } catch {
      onNotify('Selecione e copie o código na tela.');
    }
  }

  async function handleCopyPix() {
    if (!pixData?.qrCode) return;
    await handleCopyText(pixData.qrCode, 'Código Pix Copia e Cola copiado!');
  }

  async function handleGenerateDemoTicket() {
    setErrorMsg(null);
    setTicketSubmitting(true);
    try {
      const res = await api.createMpTicketPayment({
        resumeOrderCode: activeOrderCode || undefined,
        cep: activeSummary.cep,
        subtotal: activeSummary.subtotal,
        discount: activeSummary.couponDiscount,
        shipping: shippingCost,
        total: cardTotal,
        items: activeItems,
      });
      sessionStorage.setItem('nex3d_pending_order', res.orderCode);
      setActiveOrderCode(res.orderCode);
      if (res.expiresAt) {
        const ms = parseOrderUtcMs(res.expiresAt);
        if (ms > 0) setExpiresAtMs(ms);
      } else {
        setExpiresAtMs(Date.now() + 5 * 60 * 1000);
      }
      setTicketData({
        orderCode: res.orderCode,
        barcode: res.barcode,
        ticketUrl: res.ticketUrl,
        expiresAt: res.expiresAt,
        demo: res.demo,
        total: res.total,
      });
      onNotify('Boleto de demonstração gerado!');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao gerar boleto.');
    } finally {
      setTicketSubmitting(false);
    }
  }

  async function handleConfirmDemoOrder(orderCode: string, captureMethod: string) {
    setConfirmingDemo(true);
    try {
      await api.confirmDemoPixPayment(orderCode, captureMethod);
      hapticTap([14, 28, 18]);
      onPaymentApproved(orderCode);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao confirmar demonstração.');
    } finally {
      setConfirmingDemo(false);
    }
  }

  async function handleConfirmDemoPix() {
    if (!pixData) return;
    await handleConfirmDemoOrder(pixData.orderCode, 'pix');
  }

  async function handleDemoCardSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    const digits = cardNumber.replace(/\D/g, '');
    if (digits.length < 13) {
      setErrorMsg('Digite um número de cartão válido.');
      return;
    }
    if (cardExpiry.length < 5 || cardCvv.length < 3) {
      setErrorMsg('Preencha validade (MM/AA) e código de segurança (CVV).');
      return;
    }
    setCardSubmitting(true);
    try {
      const res = await api.createMpCardPayment({
        resumeOrderCode: activeOrderCode || undefined,
        cardType: tab === 'debit' ? 'debit' : 'credit',
        installments: tab === 'debit' ? 1 : installments,
        cep: activeSummary.cep,
        subtotal: activeSummary.subtotal,
        discount: activeSummary.couponDiscount,
        shipping: shippingCost,
        total: cardTotal,
        items: activeItems,
      });
      sessionStorage.setItem('nex3d_pending_order', res.orderCode);
      hapticTap([14, 28, 18]);
      onPaymentApproved(res.orderCode);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao processar cartão.');
    } finally {
      setCardSubmitting(false);
    }
  }

  const brandName = detectBrand(cardNumber.replace(/\D/g, ''));

  return (
    <div className="account-page">
      <header className="account-page__topbar">
        <div className="container account-page__topbar-inner">
          <button
            type="button"
            className="btn btn--outline btn--sm ripple-host"
            onClick={(e) => {
              spawnGlassRipple(e);
              hapticTap(8);
              if (resumeOrderCode) onGoToOrders();
              else onBackToStore();
            }}
          >
            <ArrowLeft size={16} />
            {resumeOrderCode ? 'Meus Pedidos' : 'Voltar para a loja'}
          </button>

          <span className="hud-chip liquid-glass-pill">
            <Lock size={12} color="#22C55E" />
            PAGAMENTO SEGURO
          </span>
        </div>
      </header>

      <main className="container checkout-page__main">
        {resuming ? (
          <div className="account-card liquid-glass-sheet" style={{ textAlign: 'center', marginInline: 'auto' }}>
            <Loader2 size={30} className="spin" color="#00AEFF" style={{ margin: '0 auto 10px' }} />
            <h1 className="account-card__title">Carregando seu pedido...</h1>
            <p className="account-card__subtitle">Verificando status e tempo restante de pagamento.</p>
          </div>
        ) : resumeError ? (
          <div className="account-card liquid-glass-sheet" style={{ textAlign: 'center', marginInline: 'auto' }}>
            <h1 className="account-card__title">Pedido indisponível</h1>
            <p className="account-card__subtitle">{resumeError}</p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <button type="button" className="btn btn--primary btn--full" onClick={onGoToOrders}>
                <Package size={16} />
                Voltar para Meus Pedidos
              </button>
              <button type="button" className="btn btn--outline btn--full" onClick={onBackToStore}>
                Voltar ao catálogo
              </button>
            </div>
          </div>
        ) : orderCanceled ? (
          <div className="account-card liquid-glass-sheet anim-hero-in" style={{ textAlign: 'center', marginInline: 'auto', alignItems: 'center' }}>
            <div className="payment-seal payment-seal--canceled">
              <Ban size={34} />
            </div>
            <h1 className="account-card__title">Pedido cancelado</h1>
            <p className="account-card__subtitle" style={{ maxWidth: '44ch', marginInline: 'auto' }}>
              {activeOrderCode
                ? `O pedido #${activeOrderCode} passou de 5 minutos sem pagamento e foi cancelado automaticamente. Não é possível retomá-lo.`
                : 'O prazo de 5 minutos sem pagamento expirou e este pedido foi cancelado automaticamente.'}
            </p>
            <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 10, marginTop: 6 }}>
              {activeItems.length > 0 && (
                <button
                  type="button"
                  className="btn btn--primary btn--full ripple-host"
                  style={{ minHeight: 50 }}
                  onClick={(e) => {
                    spawnGlassRipple(e);
                    hapticTap(10);
                    onReorderItems(activeItems);
                  }}
                >
                  <RotateCcw size={16} />
                  Pedir novamente
                </button>
              )}
              <button type="button" className="btn btn--outline btn--full" onClick={onGoToOrders}>
                <Package size={16} />
                Ver em Meus Pedidos
              </button>
              <button type="button" className="btn btn--ghost-dark btn--full" onClick={onBackToStore}>
                Voltar para a loja
              </button>
            </div>
          </div>
        ) : activeItems.length === 0 ? (
          <div className="account-card liquid-glass-sheet" style={{ textAlign: 'center', marginInline: 'auto' }}>
            <h1 className="account-card__title">Sua sacola está vazia</h1>
            <p className="account-card__subtitle">
              Adicione uma peça 3D na sacola para finalizar o pagamento aqui.
            </p>
            <button type="button" className="btn btn--primary" onClick={onBackToStore}>
              Voltar ao catálogo
            </button>
          </div>
        ) : (
          <div className="checkout-grid">
            {/* Coluna Principal: Escolha e Pague direto aqui sem sair do site */}
            <div className="account-card liquid-glass-sheet anim-hero-in" style={{ maxWidth: 'none' }}>
              <div className="account-card__head">
                <div className="account-region-pill liquid-glass-pill">
                  <ShieldCheck size={13} />
                  <span>Checkout seguro · Pix, cartões, boleto e Mercado Pago</span>
                </div>
                <h1 className="account-card__title">Como você quer pagar?</h1>
                <LegalNote>
                  Os dados do pagamento vão para o Mercado Pago. Antes de pagar, veja os <TermsLink /> e a{' '}
                  <PrivacyLink />.
                </LegalNote>
              </div>

              {expiresAtMs > 0 && (
                <div className={`checkout-timer-bar ${remainingSec <= 60 ? 'checkout-timer-bar--urgent' : ''}`}>
                  <Clock size={16} style={{ flexShrink: 0 }} />
                  <span>
                    <strong>Pagamento em andamento</strong> · Conclua em{' '}
                    <strong>{formatCountdown(remainingSec)}</strong> ou o pedido será cancelado
                    automaticamente.
                  </span>
                </div>
              )}

              {mpConfig && !mpConfig.configured && (
                <div className="mp-demo-banner">
                  <Sparkles size={16} color="#00AEFF" style={{ flexShrink: 0, marginTop: 2 }} />
                  <div>
                    <strong>Modo Demonstração ativo:</strong> cole suas chaves{' '}
                    <code>MP_PUBLIC_KEY</code> e <code>MP_ACCESS_TOKEN</code> do Mercado Pago no
                    arquivo <code>.env</code> e reinicie o servidor para ativar cobranças reais em
                    Pix, Crédito e Débito.
                  </div>
                </div>
              )}

              {/* 5 Abas: Pix / Crédito / Débito+Pré-pago / Boleto / Mercado Pago */}
              <div className="pay-tabs pay-tabs--five liquid-glass-tile" role="tablist" aria-label="Forma de pagamento">
                <button
                  type="button"
                  role="tab"
                  aria-selected={tab === 'pix'}
                  className={`pay-tab ripple-host ${tab === 'pix' ? 'pay-tab--active' : ''}`}
                  onClick={(e) => {
                    spawnGlassRipple(e);
                    hapticTap(8);
                    setErrorMsg(null);
                    setTab('pix');
                  }}
                >
                  <QrCode size={18} />
                  <span>Pix</span>
                  <span className="pay-tab__badge">-5%</span>
                </button>

                <button
                  type="button"
                  role="tab"
                  aria-selected={tab === 'credit'}
                  className={`pay-tab ripple-host ${tab === 'credit' ? 'pay-tab--active' : ''}`}
                  onClick={(e) => {
                    spawnGlassRipple(e);
                    hapticTap(8);
                    setErrorMsg(null);
                    setTab('credit');
                  }}
                >
                  <CreditCard size={18} />
                  <span>Crédito</span>
                  <span className="pay-tab__sub">até {STORE_CONFIG.maxInstallments}x</span>
                </button>

                <button
                  type="button"
                  role="tab"
                  aria-selected={tab === 'debit'}
                  className={`pay-tab ripple-host ${tab === 'debit' ? 'pay-tab--active' : ''}`}
                  onClick={(e) => {
                    spawnGlassRipple(e);
                    hapticTap(8);
                    setErrorMsg(null);
                    setTab('debit');
                  }}
                >
                  <Landmark size={18} />
                  <span>Débito</span>
                  <span className="pay-tab__sub">e pré-pago</span>
                </button>

                <button
                  type="button"
                  role="tab"
                  aria-selected={tab === 'ticket'}
                  className={`pay-tab pay-tab--wide ripple-host ${tab === 'ticket' ? 'pay-tab--active' : ''}`}
                  onClick={(e) => {
                    spawnGlassRipple(e);
                    hapticTap(8);
                    setErrorMsg(null);
                    setTab('ticket');
                  }}
                >
                  <Barcode size={18} />
                  <span>Boleto</span>
                  <span className="pay-tab__sub">1–2 dias úteis</span>
                </button>

                <button
                  type="button"
                  role="tab"
                  aria-selected={tab === 'wallet'}
                  className={`pay-tab pay-tab--wide ripple-host ${tab === 'wallet' ? 'pay-tab--active' : ''}`}
                  onClick={(e) => {
                    spawnGlassRipple(e);
                    hapticTap(8);
                    setErrorMsg(null);
                    setTab('wallet');
                  }}
                >
                  <Wallet size={18} />
                  <span>Mercado Pago</span>
                  <span className="pay-tab__sub">saldo e débito</span>
                </button>
              </div>

              {errorMsg && (
                <div className="auth-alert anim-fade-soft" role="alert">
                  {errorMsg}
                </div>
              )}

              {/* ABA 1: PIX DIRETO NA TELA */}
              {tab === 'pix' && (
                <div className="anim-fade-soft" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                  {pixLoading || (!pixData && !errorMsg) ? (
                    <div style={{ textAlign: 'center', padding: '36px 12px', color: 'var(--ink-secondary)' }}>
                      <Loader2 size={30} className="spin" color="#00AEFF" style={{ margin: '0 auto 12px' }} />
                      <div>Gerando QR Code Pix instantâneo...</div>
                    </div>
                  ) : !pixData ? (
                    <div className="pix-box liquid-glass-tile" style={{ textAlign: 'center', padding: '28px 20px' }}>
                      <QrCode size={42} color="#00AEFF" strokeWidth={1.6} />
                      <p style={{ fontSize: '0.86rem', color: 'var(--ink-secondary)', maxWidth: '42ch' }}>
                        Não foi possível gerar o QR Code Pix agora. Confira o aviso acima ou tente
                        novamente.
                      </p>
                      <button
                        type="button"
                        className="btn btn--primary btn--sm"
                        onClick={() => {
                          pixRequestedRef.current = true;
                          generatePix();
                        }}
                      >
                        Tentar gerar Pix novamente
                      </button>
                    </div>
                  ) : (
                    <div className="pix-box liquid-glass-tile">
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%', gap: 8 }}>
                        <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.76rem', color: 'var(--nex-cyan)' }}>
                          PEDIDO #{pixData.orderCode}
                        </span>
                        <span className="pix-live-pill">
                          <span className="hud-chip__dot" />
                          Aguardando Pix...
                        </span>
                      </div>

                      <div className="pix-qr-frame">
                        {pixData.qrCodeBase64 ? (
                          <img
                            src={`data:image/png;base64,${pixData.qrCodeBase64}`}
                            alt="QR Code Pix NEX3D"
                            style={{ width: 184, height: 184, objectFit: 'contain' }}
                          />
                        ) : (
                          <QrCode size={160} color="#0A0F1E" strokeWidth={1.5} />
                        )}
                      </div>

                      <div style={{ textAlign: 'center' }}>
                        <div style={{ fontSize: '0.82rem', color: 'var(--ink-muted)' }}>
                          Valor com 5% de desconto no Pix
                        </div>
                        <div style={{ fontFamily: 'var(--font-display)', fontSize: '1.7rem', fontWeight: 800, color: '#4ADE80' }}>
                          {formatBRL(pixData.total)}
                        </div>
                      </div>

                      <div className="pix-copy-code">{pixData.qrCode}</div>

                      <button
                        type="button"
                        className="btn btn--primary btn--full ripple-host"
                        style={{ minHeight: 50 }}
                        onClick={(e) => {
                          spawnGlassRipple(e);
                          handleCopyPix();
                        }}
                      >
                        <Copy size={17} />
                        Copiar código Pix (Copia e Cola)
                      </button>

                      <p style={{ fontSize: '0.78rem', color: 'var(--ink-muted)', textAlign: 'center' }}>
                        Abra o app do seu banco, escaneie ou cole o código acima. Assim que você pagar,
                        esta página confirma automaticamente e libera o acompanhamento no WhatsApp!
                      </p>

                      {pixData.demo && (
                        <button
                          type="button"
                          disabled={confirmingDemo}
                          className="btn btn--whatsapp btn--full btn--sm"
                          onClick={handleConfirmDemoPix}
                        >
                          {confirmingDemo ? (
                            <>
                              <Loader2 size={15} className="spin" />
                              Confirmando...
                            </>
                          ) : (
                            <>
                              <CheckCircle2 size={16} />
                              Simular pagamento Pix aprovado (Teste)
                            </>
                          )}
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* ABA 2 & 3: CARTÃO DE CRÉDITO OU DÉBITO / PRÉ-PAGO TRANSPARENTE */}
              {(tab === 'credit' || tab === 'debit') && (
                <div className="anim-fade-soft" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                  <div className="pay-brands">
                    {tab === 'credit' ? (
                      <>
                        <span>Visa</span>
                        <span>Mastercard</span>
                        <span>Elo</span>
                        <span>Amex</span>
                        <span className="pay-brands__accent">Até {STORE_CONFIG.maxInstallments}x sem juros</span>
                      </>
                    ) : (
                      <>
                        <span>Elo Débito / Caixa</span>
                        <span>Visa Pré-pago</span>
                        <span>Master Pré-pago</span>
                        <span className="pay-brands__accent">À vista na hora</span>
                      </>
                    )}
                  </div>

                  {tab === 'debit' && (
                    <div className="pay-note">
                      Digite direto seu cartão <strong>Elo Débito</strong> (incl. Caixa Virtual) ou{' '}
                      <strong>pré-pago / débito virtual</strong> (Visa, Mastercard e Elo) — sempre{' '}
                      <strong>à vista</strong> (cartões de crédito ficam bloqueados nesta aba). Se o
                      seu banco pedir débito físico Visa/Master fora do Checkout Transparente, use{' '}
                      <button
                        type="button"
                        className="account-link-btn"
                        onClick={() => {
                          setErrorMsg(null);
                          setTab('pix');
                        }}
                      >
                        Pix (-5%)
                      </button>{' '}
                      ou{' '}
                      <button
                        type="button"
                        className="account-link-btn"
                        onClick={() => {
                          setErrorMsg(null);
                          setTab('wallet');
                        }}
                      >
                        Mercado Pago
                      </button>
                      .
                    </div>
                  )}

                  {mpConfig?.configured ? (
                    <div>
                      {brickLoading && (
                        <div style={{ textAlign: 'center', padding: 28, color: 'var(--ink-muted)' }}>
                          <Loader2 size={24} className="spin" style={{ margin: '0 auto 8px' }} />
                          Carregando pagamento seguro com cartão ({tab === 'credit' ? 'Crédito' : 'Débito / Pré-pago'})...
                        </div>
                      )}
                      <div key={tab} id={`mp-payment-brick-${tab}`} />
                    </div>
                  ) : (
                    <form onSubmit={handleDemoCardSubmit} className="account-form">
                      {/* Prévia visual elegante do cartão */}
                      <div className="virtual-card liquid-glass-tile">
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.7rem', color: 'var(--nex-cyan)' }}>
                            {tab === 'credit' ? 'CARTÃO DE CRÉDITO' : 'CARTÃO DE DÉBITO'}
                          </span>
                          <strong style={{ fontFamily: 'var(--font-display)', fontSize: '0.82rem', letterSpacing: '0.08em' }}>
                            {brandName}
                          </strong>
                        </div>
                        <div style={{ fontFamily: 'var(--font-mono)', fontSize: '1.15rem', letterSpacing: '0.14em', margin: '14px 0' }}>
                          {cardNumber || '•••• •••• •••• ••••'}
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.74rem', color: 'var(--ink-secondary)' }}>
                          <span style={{ textTransform: 'uppercase' }}>{cardHolder || 'NOME NO CARTÃO'}</span>
                          <span style={{ fontFamily: 'var(--font-mono)' }}>{cardExpiry || 'MM/AA'}</span>
                        </div>
                      </div>

                      <div>
                        <label className="auth-label" htmlFor="card-num">
                          Número do cartão ({tab === 'credit' ? 'Crédito' : 'Débito'})
                        </label>
                        <input
                          id="card-num"
                          required
                          type="text"
                          inputMode="numeric"
                          autoComplete="cc-number"
                          className="text-input"
                          placeholder="0000 0000 0000 0000"
                          value={cardNumber}
                          onChange={(e) => setCardNumber(formatCardNumber(e.target.value))}
                        />
                      </div>

                      <div>
                        <label className="auth-label" htmlFor="card-holder">
                          Nome impresso no cartão
                        </label>
                        <input
                          id="card-holder"
                          required
                          type="text"
                          autoComplete="cc-name"
                          className="text-input"
                          placeholder="Como está no cartão"
                          value={cardHolder}
                          onChange={(e) => setCardHolder(e.target.value)}
                        />
                      </div>

                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                        <div>
                          <label className="auth-label" htmlFor="card-exp">
                            Validade
                          </label>
                          <input
                            id="card-exp"
                            required
                            type="text"
                            inputMode="numeric"
                            autoComplete="cc-exp"
                            className="text-input"
                            placeholder="MM/AA"
                            value={cardExpiry}
                            onChange={(e) => setCardExpiry(formatExpiry(e.target.value))}
                          />
                        </div>
                        <div>
                          <label className="auth-label" htmlFor="card-cvv">
                            CVV
                          </label>
                          <input
                            id="card-cvv"
                            required
                            type="text"
                            inputMode="numeric"
                            maxLength={4}
                            autoComplete="cc-csc"
                            className="text-input"
                            placeholder="123"
                            value={cardCvv}
                            onChange={(e) => setCardCvv(e.target.value.replace(/\D/g, '').slice(0, 4))}
                          />
                        </div>
                      </div>

                      <div className={tab === 'credit' ? 'checkout-card-row' : 'checkout-card-row checkout-card-row--single'}>
                        <div>
                          <label className="auth-label" htmlFor="card-cpf">
                            CPF do titular
                          </label>
                          <input
                            id="card-cpf"
                            required
                            type="text"
                            inputMode="numeric"
                            className="text-input"
                            placeholder="000.000.000-00"
                            value={cardCpf}
                            onChange={(e) => setCardCpf(formatCpf(e.target.value))}
                          />
                        </div>

                        {tab === 'credit' && (
                          <div>
                            <label className="auth-label" htmlFor="card-inst">
                              Parcelas
                            </label>
                            <div className="select-wrap" style={{ width: '100%' }}>
                              <select
                                id="card-inst"
                                className="text-input select-input"
                                style={{ width: '100%', paddingRight: 34 }}
                                value={installments}
                                onChange={(e) => setInstallments(Number(e.target.value))}
                              >
                                {[1, 2, 3, 4, 5, 6].map((n) => (
                                  <option key={n} value={n}>
                                    {n}x de {formatBRL(cardTotal / n)} sem juros
                                  </option>
                                ))}
                              </select>
                              <ChevronDown size={15} className="select-wrap__icon" />
                            </div>
                          </div>
                        )}
                      </div>

                      <button
                        type="submit"
                        disabled={cardSubmitting}
                        className="btn btn--primary btn--full ripple-host"
                        style={{ minHeight: 52, marginTop: 4 }}
                        onClick={(e) => spawnGlassRipple(e)}
                      >
                        {cardSubmitting ? (
                          <>
                            <Loader2 size={17} className="spin" />
                            Processando pagamento...
                          </>
                        ) : (
                          <>
                            <Lock size={16} />
                            Pagar {formatBRL(cardTotal)} no {tab === 'credit' ? 'Crédito' : 'Débito'}
                          </>
                        )}
                      </button>
                    </form>
                  )}
                </div>
              )}

              {/* ABA 4: BOLETO BANCÁRIO */}
              {tab === 'ticket' && (
                <div className="anim-fade-soft" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                  {ticketData ? (
                    <div className="pix-box liquid-glass-tile">
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%', gap: 8 }}>
                        <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.76rem', color: 'var(--nex-cyan)' }}>
                          PEDIDO #{ticketData.orderCode}
                        </span>
                        <span className="pix-live-pill" style={{ color: '#FBBF24' }}>
                          Boleto gerado
                        </span>
                      </div>

                      <Barcode size={58} color="#00AEFF" strokeWidth={1.4} />

                      <div style={{ textAlign: 'center' }}>
                        <div style={{ fontSize: '0.82rem', color: 'var(--ink-muted)' }}>
                          Valor do boleto bancário
                        </div>
                        <div style={{ fontFamily: 'var(--font-display)', fontSize: '1.65rem', fontWeight: 800, color: '#FFFFFF' }}>
                          {formatBRL(ticketData.total)}
                        </div>
                        {ticketData.expiresAt && (
                          <div style={{ fontSize: '0.76rem', color: 'var(--ink-secondary)', marginTop: 2 }}>
                            Vencimento:{' '}
                            {new Date(ticketData.expiresAt).toLocaleDateString('pt-BR')}
                          </div>
                        )}
                      </div>

                      {ticketData.barcode && (
                        <div className="pix-copy-code">{ticketData.barcode}</div>
                      )}

                      <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 8 }}>
                        {ticketData.barcode && (
                          <button
                            type="button"
                            className="btn btn--primary btn--full ripple-host"
                            style={{ minHeight: 48 }}
                            onClick={(e) => {
                              spawnGlassRipple(e);
                              handleCopyText(
                                ticketData.barcode,
                                'Código de barras do boleto copiado!'
                              );
                            }}
                          >
                            <Copy size={17} />
                            Copiar código do boleto
                          </button>
                        )}

                        {ticketData.ticketUrl && (
                          <a
                            href={ticketData.ticketUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="btn btn--outline btn--full"
                          >
                            <ExternalLink size={16} />
                            Abrir / baixar boleto em PDF
                          </a>
                        )}

                        <a
                          href={buildWhatsAppUrl(
                            `Olá NEX3D! Gerei o boleto do pedido *#${ticketData.orderCode}* (${formatBRL(
                              ticketData.total
                            )}) e quero acompanhar por aqui.`
                          )}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="btn btn--whatsapp btn--full btn--sm"
                        >
                          <MessageCircle size={16} />
                          Acompanhar no WhatsApp
                        </a>

                        {ticketData.demo && (
                          <button
                            type="button"
                            disabled={confirmingDemo}
                            className="btn btn--outline btn--full btn--sm"
                            onClick={() => handleConfirmDemoOrder(ticketData.orderCode, 'ticket')}
                          >
                            <CheckCircle2 size={15} />
                            Simular boleto aprovado (Teste)
                          </button>
                        )}
                      </div>

                      <p style={{ fontSize: '0.76rem', color: 'var(--ink-muted)', textAlign: 'center' }}>
                        A compensação do boleto leva de 1 a 2 dias úteis. Assim que o banco confirmar,
                        seu pedido entra automaticamente na fila de impressão 3D.
                      </p>
                    </div>
                  ) : mpConfig?.configured ? (
                    <>
                      <div className="pay-note">
                        Pague em qualquer banco, app ou lotérica. Compensação em <strong>1 a 2 dias úteis</strong> — para aprovação na hora e 5% OFF, prefira{' '}
                        <button
                          type="button"
                          className="account-link-btn"
                          onClick={() => {
                            setErrorMsg(null);
                            setTab('pix');
                          }}
                        >
                          Pix
                        </button>
                        .
                      </div>
                      {brickLoading && (
                        <div style={{ textAlign: 'center', padding: 28, color: 'var(--ink-muted)' }}>
                          <Loader2 size={24} className="spin" style={{ margin: '0 auto 8px' }} />
                          Carregando emissão de boleto bancário...
                        </div>
                      )}
                      <div key="ticket" id="mp-payment-brick-ticket" />
                    </>
                  ) : (
                    <div className="pix-box liquid-glass-tile" style={{ textAlign: 'center' }}>
                      <Barcode size={48} color="#00AEFF" strokeWidth={1.5} />
                      <div style={{ fontSize: '0.88rem', color: 'var(--ink-secondary)', maxWidth: '40ch' }}>
                        Gere um boleto de demonstração no valor de{' '}
                        <strong style={{ color: '#FFFFFF' }}>{formatBRL(cardTotal)}</strong>.
                      </div>
                      <button
                        type="button"
                        disabled={ticketSubmitting}
                        className="btn btn--primary btn--full"
                        onClick={handleGenerateDemoTicket}
                      >
                        {ticketSubmitting ? 'Gerando...' : 'Gerar boleto (Demonstração)'}
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* ABA 5: CARTEIRA MERCADO PAGO (SALDO, DÉBITO, CARTÕES SALVOS, LINHA DE CRÉDITO) */}
              {tab === 'wallet' && (
                <div className="anim-fade-soft" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                  <div className="pix-box liquid-glass-tile" style={{ alignItems: 'stretch', gap: 16 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                      <span className="wallet-icon-badge">
                        <Wallet size={22} />
                      </span>
                      <div>
                        <strong style={{ fontFamily: 'var(--font-display)', fontSize: '1rem', display: 'block', color: '#FFFFFF' }}>
                          Pague com sua conta Mercado Pago
                        </strong>
                        <span style={{ fontSize: '0.78rem', color: 'var(--ink-secondary)' }}>
                          Todas as opções da sua conta em 1 toque · Retorno automático para a NEX3D
                        </span>
                      </div>
                    </div>

                    <ul className="wallet-benefits">
                      <li>
                        <Check size={15} color="#4ADE80" />
                        <span>Saldo disponível em conta Mercado Pago</span>
                      </li>
                      <li>
                        <Check size={15} color="#4ADE80" />
                        <span>Cartão de débito (Visa, Mastercard e Elo) e pré-pago</span>
                      </li>
                      <li>
                        <Check size={15} color="#4ADE80" />
                        <span>Cartões já salvos na sua conta em até {STORE_CONFIG.maxInstallments}x</span>
                      </li>
                      <li>
                        <Check size={15} color="#4ADE80" />
                        <span>Linha de Crédito (parcelado sem cartão, sujeito à conta)</span>
                      </li>
                    </ul>

                    {walletLoading || (!walletData && !errorMsg) ? (
                      <div style={{ textAlign: 'center', padding: '18px 0', color: 'var(--ink-secondary)' }}>
                        <Loader2 size={24} className="spin" color="#00AEFF" style={{ margin: '0 auto 8px' }} />
                        Preparando checkout Mercado Pago...
                      </div>
                    ) : !walletData ? (
                      <button
                        type="button"
                        className="btn btn--primary btn--full"
                        onClick={() => {
                          walletRequestedRef.current = true;
                          prepareWallet();
                        }}
                      >
                        Tentar novamente
                      </button>
                    ) : walletData.demo ? (
                      <div className="pay-note" style={{ textAlign: 'center' }}>
                        Configure as credenciais de produção do Mercado Pago para habilitar o botão
                        oficial de carteira Mercado Pago.
                      </div>
                    ) : (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                        <div id="mp-wallet-brick" />
                        {walletData.initPoint && (
                          <a
                            href={walletData.initPoint}
                            className="btn btn--outline btn--full btn--sm ripple-host"
                            onClick={(e) => {
                              spawnGlassRipple(e);
                              hapticTap(10);
                            }}
                          >
                            <ExternalLink size={15} />
                            Abrir página direta do Mercado Pago · {formatBRL(cardTotal)}
                          </a>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Coluna Resumo do Pedido */}
            <aside className="account-card liquid-glass-card checkout-summary-card">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <h2 style={{ fontFamily: 'var(--font-display)', fontSize: '1.05rem', fontWeight: 700 }}>
                  Resumo do pedido
                </h2>
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.72rem', color: 'var(--nex-cyan)' }}>
                  {activeItems.reduce((a, b) => a + b.quantity, 0)} item(ns)
                </span>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {activeItems.map((item) => (
                  <div
                    key={item.cartKey}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 10,
                      paddingBottom: 10,
                      borderBottom: '1px solid var(--border-subtle)',
                    }}
                  >
                    <img
                      src={item.image}
                      alt={item.name}
                      style={{
                        width: 50,
                        height: 50,
                        borderRadius: 10,
                        objectFit: 'cover',
                        background: 'var(--bg-studio)',
                        flexShrink: 0,
                      }}
                    />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: '0.84rem', fontWeight: 700, lineHeight: 1.25 }}>
                        {item.quantity}x {item.name}
                      </div>
                      <div style={{ fontSize: '0.72rem', color: 'var(--ink-muted)' }}>
                        {item.colorName} · {item.sizeLabel}
                      </div>
                    </div>
                    <strong style={{ fontSize: '0.84rem', whiteSpace: 'nowrap' }}>
                      {formatBRL(item.unitPrice * item.quantity)}
                    </strong>
                  </div>
                ))}
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: '0.84rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--ink-secondary)' }}>
                  <span>Subtotal</span>
                  <span>{formatBRL(activeSummary.subtotal)}</span>
                </div>
                {activeSummary.couponDiscount > 0 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--success)' }}>
                    <span>{activeSummary.couponCode ? `Cupom (${activeSummary.couponCode})` : 'Desconto'}</span>
                    <span>−{formatBRL(activeSummary.couponDiscount)}</span>
                  </div>
                )}
                {tab === 'pix' && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--success)' }}>
                    <span>Desconto Pix (5%)</span>
                    <span>−{formatBRL(discountedSub * STORE_CONFIG.pixDiscountRate)}</span>
                  </div>
                )}
                {shippingCost > 0 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--ink-secondary)' }}>
                    <span>Entrega São Luís — MA</span>
                    <span>{formatBRL(shippingCost)}</span>
                  </div>
                )}
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'baseline',
                    paddingTop: 10,
                    marginTop: 4,
                    borderTop: '1px solid var(--border-subtle)',
                  }}
                >
                  <strong>Total</strong>
                  <strong
                    key={activeTotal}
                    className="anim-fade-soft"
                    style={{ fontFamily: 'var(--font-display)', fontSize: '1.35rem', color: tab === 'pix' ? '#4ADE80' : '#FFFFFF' }}
                  >
                    {formatBRL(activeTotal)}
                  </strong>
                </div>
              </div>

              <div className="account-slz-note">
                Produção e entrega exclusiva em <strong>São Luís — MA</strong>. Assim que o pagamento
                for aprovado, você acompanha tudo pelo WhatsApp!
              </div>
            </aside>
          </div>
        )}
      </main>
    </div>
  );
}
