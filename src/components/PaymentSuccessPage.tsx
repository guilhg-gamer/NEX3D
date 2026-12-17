import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  ExternalLink,
  Loader2,
  MapPin,
  MessageCircle,
  Package,
  RefreshCw,
} from 'lucide-react';
import { hapticTap, spawnGlassRipple } from '../hooks/useAndroidUX';
import { api, type OrderRecord, type UserProfile } from '../services/api';
import { buildWhatsAppUrl, formatBRL, formatPaymentMethodLabel } from '../utils/format';
import type { AccountRoute } from './AccountPage';

interface PaymentSuccessPageProps {
  user: UserProfile | null;
  onNavigate: (path: '/' | AccountRoute) => void;
  onPaymentConfirmed: () => void;
}

export function PaymentSuccessPage({
  user,
  onNavigate,
  onPaymentConfirmed,
}: PaymentSuccessPageProps) {
  const [status, setStatus] = useState<'checking' | 'paid' | 'pending' | 'canceled' | 'error'>('checking');
  const [order, setOrder] = useState<OrderRecord | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [checkingManual, setCheckingManual] = useState(false);
  const confirmedOnceRef = useRef(false);

  const verifyNow = useCallback(
    async (silent = false) => {
      if (!silent) setCheckingManual(true);
      try {
        const params = new URLSearchParams(window.location.search);
        const orderNsu =
          params.get('order_nsu') ||
          params.get('external_reference') ||
          params.get('pedido') ||
          sessionStorage.getItem('nex3d_pending_order') ||
          '';
        const paymentId = params.get('payment_id') || params.get('collection_id') || '';
        const transactionNsu = params.get('transaction_nsu') || '';
        const slug = params.get('slug') || params.get('invoice_slug') || '';
        const captureMethod = params.get('capture_method') || '';
        const receiptUrl = params.get('receipt_url') || '';

        if (!orderNsu) {
          setStatus('error');
          setErrorMsg('Não encontramos o código do pedido neste link.');
          return false;
        }

        const res = await api.verifyInfinitePayPayment({
          order_nsu: orderNsu,
          payment_id: paymentId || undefined,
          transaction_nsu: transactionNsu || undefined,
          slug: slug || undefined,
          capture_method: captureMethod || undefined,
          receipt_url: receiptUrl || undefined,
        });

        setOrder(res.order);

        if (res.canceled || res.order?.paymentStatus === 'canceled') {
          setStatus('canceled');
          sessionStorage.removeItem('nex3d_pending_order');
          return true;
        } else if (res.paid) {
          setStatus('paid');
          if (!confirmedOnceRef.current) {
            confirmedOnceRef.current = true;
            sessionStorage.removeItem('nex3d_pending_order');
            hapticTap([14, 28, 18, 28, 24]);
            onPaymentConfirmed();
          }
          return true;
        } else {
          setStatus('pending');
          return false;
        }
      } catch (err) {
        setStatus('error');
        setErrorMsg(
          err instanceof Error
            ? err.message
            : 'Não foi possível verificar seu pagamento agora.'
        );
        return false;
      } finally {
        if (!silent) setCheckingManual(false);
      }
    },
    [onPaymentConfirmed]
  );

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    let cancelled = false;
    let attempts = 0;
    let timerId = 0;

    async function poll() {
      if (cancelled) return;
      const isPaid = await verifyNow(true);
      attempts += 1;
      if (!isPaid && !cancelled && attempts < 6) {
        timerId = window.setTimeout(poll, 3000);
      }
    }

    poll();
    return () => {
      cancelled = true;
      window.clearTimeout(timerId);
    };
  }, [verifyNow]);

  const whatsAppMessage = order
    ? [
        `Olá NEX3D! Acabei de concluir o pagamento do pedido *#${order.orderCode}* no site e quero acompanhar por aqui!`,
        `• Cliente: ${order.customerName}`,
        order.neighborhood || order.address
          ? `• Entrega (São Luís — MA): ${[order.address, order.neighborhood, order.cep].filter(Boolean).join(' · ')}`
          : '• Cidade: São Luís — MA',
        '',
        ...order.items.map(
          (i) =>
            `• ${i.quantity}x ${i.name} (${i.colorName}${i.sizeLabel ? `, ${i.sizeLabel}` : ''})`
        ),
        '',
        `• Status no site: *${order.status}*`,
        `• Pagamento: *${formatPaymentMethodLabel(order.paymentMethod)}*`,
        `• Valor: *${formatBRL(order.total)}*`,
        order.receiptUrl ? `• Comprovante: ${order.receiptUrl}` : '',
      ]
        .filter(Boolean)
        .join('\n')
    : 'Olá NEX3D! Acabei de concluir meu pagamento no site e gostaria de acompanhar meu pedido pelo WhatsApp.';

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
              onNavigate('/');
            }}
          >
            <ArrowLeft size={16} />
            Voltar para a loja
          </button>

          <button
            type="button"
            className="floating-brand"
            onClick={() => onNavigate('/')}
            aria-label="NEX3D — Página inicial"
          >
            <img
              src="/assets/brand/nex3d-tile.png"
              alt=""
              aria-hidden="true"
              className="floating-brand__rounded-icon"
            />
            <img
              src="/assets/brand/nex3d-wordmark.webp"
              alt="NEX3D"
              className="floating-brand__wordmark-img"
            />
          </button>
        </div>
      </header>

      <main className="container account-page__main">
        <div className="account-card liquid-glass-sheet anim-hero-in" style={{ textAlign: 'center' }}>
          {status === 'checking' && (
            <div style={{ padding: '32px 12px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14 }}>
              <div className="payment-seal payment-seal--checking">
                <Loader2 size={34} className="spin" />
              </div>
              <h1 className="account-card__title">Confirmando seu pagamento...</h1>
              <p className="account-card__subtitle" style={{ maxWidth: '42ch' }}>
                Estamos validando automaticamente a confirmação do pagamento para liberar seu
                pedido na fila de impressão 3D.
              </p>
            </div>
          )}

          {status === 'paid' && order && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 18, alignItems: 'center' }}>
              <div className="payment-seal payment-seal--paid anim-pop">
                <CheckCircle2 size={38} strokeWidth={2.2} />
              </div>

              <div>
                <div className="account-region-pill liquid-glass-pill" style={{ margin: '0 auto 10px', color: '#4ADE80' }}>
                  <span>PAGAMENTO CONFIRMADO AUTOMATICAMENTE</span>
                </div>
                <h1 className="account-card__title">Pagamento concluído!</h1>
                <p className="account-card__subtitle" style={{ marginTop: 8, maxWidth: '46ch', marginInline: 'auto' }}>
                  Seu pedido <strong>#{order.orderCode}</strong> já consta como pago aqui na{' '}
                  <strong>NEX3D</strong> e entrou na nossa fila de impressão 3D em{' '}
                  <strong>São Luís — MA</strong>. Agora acompanhe o andamento e a entrega direto no
                  nosso WhatsApp!
                </p>
              </div>

              {/* Resumo do Pedido Confirmado */}
              <div
                className="liquid-glass-tile"
                style={{
                  width: '100%',
                  textAlign: 'left',
                  padding: 18,
                  borderRadius: 18,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 12,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                  <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.84rem', fontWeight: 700 }}>
                    Pedido #{order.orderCode}
                  </span>
                  <span className="status-pill-paid">
                    {order.status}
                  </span>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: '0.86rem', color: 'var(--ink-secondary)' }}>
                  {order.items.map((it, idx) => (
                    <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', gap: 10 }}>
                      <span>
                        • {it.quantity}x <strong>{it.name}</strong> ({it.colorName})
                      </span>
                      <span style={{ whiteSpace: 'nowrap' }}>{formatBRL(it.unitPrice * it.quantity)}</span>
                    </div>
                  ))}
                </div>

                {(order.neighborhood || order.address) && (
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'flex-start',
                      gap: 8,
                      fontSize: '0.8rem',
                      color: 'var(--ink-muted)',
                      paddingTop: 10,
                      borderTop: '1px solid var(--border-subtle)',
                    }}
                  >
                    <MapPin size={15} color="#00AEFF" style={{ flexShrink: 0, marginTop: 1 }} />
                    <span>
                      Entrega em São Luís — MA:{' '}
                      {[order.address, order.neighborhood, order.cep].filter(Boolean).join(' · ')}
                    </span>
                  </div>
                )}

                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    paddingTop: 10,
                    borderTop: '1px solid var(--border-subtle)',
                  }}
                >
                  <span style={{ fontSize: '0.82rem', color: 'var(--ink-muted)' }}>
                    Método:{' '}
                    <strong style={{ color: '#FFFFFF' }}>
                      {formatPaymentMethodLabel(order.paymentMethod)}
                    </strong>
                  </span>
                  <strong style={{ fontFamily: 'var(--font-display)', fontSize: '1.2rem', color: 'var(--success)' }}>
                    {formatBRL(order.total)}
                  </strong>
                </div>
              </div>

              {/* CTA Principal: Acompanhar no WhatsApp */}
              <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 10 }}>
                <a
                  href={buildWhatsAppUrl(whatsAppMessage)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn--whatsapp btn--full ripple-host"
                  style={{ minHeight: 54, fontSize: '0.94rem', paddingInline: 16 }}
                  onClick={(e) => {
                    spawnGlassRipple(e);
                    hapticTap(12);
                  }}
                >
                  <MessageCircle size={19} style={{ flexShrink: 0 }} />
                  <span>Acompanhar no WhatsApp</span>
                </a>

                {order.receiptUrl && (
                  <a
                    href={order.receiptUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn btn--outline btn--full"
                  >
                    <ExternalLink size={16} />
                    Ver comprovante oficial
                  </a>
                )}

                <div style={{ display: 'grid', gridTemplateColumns: user ? '1fr 1fr' : '1fr', gap: 10 }}>
                  {user && (
                    <button
                      type="button"
                      className="btn btn--outline btn--full"
                      onClick={() => onNavigate('/minha-conta')}
                    >
                      <Package size={16} />
                      Ver em Meus Pedidos
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn btn--ghost-dark btn--full"
                    onClick={() => onNavigate('/')}
                  >
                    Voltar para a loja
                  </button>
                </div>
              </div>
            </div>
          )}

          {status === 'pending' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16, alignItems: 'center', padding: '16px 0' }}>
              <div className="payment-seal payment-seal--pending">
                <Clock size={34} />
              </div>
              <h1 className="account-card__title">Aguardando confirmação do pagamento</h1>
              <p className="account-card__subtitle" style={{ maxWidth: '44ch' }}>
                {order
                  ? `Recebemos o registro do pedido #${order.orderCode}. Assim que o pagamento (Pix ou cartão) for aprovado, o status atualiza automaticamente aqui.`
                  : 'Assim que o pagamento for aprovado, seu pedido será confirmado automaticamente.'}
              </p>

              <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 10 }}>
                <button
                  type="button"
                  disabled={checkingManual}
                  className="btn btn--primary btn--full"
                  onClick={() => verifyNow(false)}
                >
                  <RefreshCw size={16} className={checkingManual ? 'spin' : ''} />
                  {checkingManual ? 'Verificando...' : 'Verificar confirmação agora'}
                </button>

                {order?.checkoutUrl && (
                  <a
                    href={order.checkoutUrl}
                    className="btn btn--outline btn--full"
                  >
                    <ExternalLink size={16} />
                    Voltar para a tela de pagamento
                  </a>
                )}

                <a
                  href={buildWhatsAppUrl(whatsAppMessage)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn--whatsapp btn--full"
                >
                  <MessageCircle size={18} />
                  Falar com a NEX3D no WhatsApp
                </a>
              </div>
            </div>
          )}

          {status === 'canceled' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16, alignItems: 'center', padding: '16px 0' }}>
              <div className="payment-seal payment-seal--canceled">
                <Clock size={34} />
              </div>
              <h1 className="account-card__title">Pedido cancelado</h1>
              <p className="account-card__subtitle" style={{ maxWidth: '44ch' }}>
                {order
                  ? `O pedido #${order.orderCode} passou de 5 minutos sem confirmação de pagamento e foi cancelado automaticamente. Para comprar, faça um novo pedido na loja.`
                  : 'O prazo de 5 minutos para pagamento expirou e este pedido foi cancelado automaticamente.'}
              </p>
              <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 10 }}>
                <button
                  type="button"
                  className="btn btn--primary btn--full"
                  onClick={() => onNavigate('/')}
                >
                  Fazer novo pedido
                </button>
                {user && (
                  <button
                    type="button"
                    className="btn btn--outline btn--full"
                    onClick={() => onNavigate('/minha-conta')}
                  >
                    Ver em Meus Pedidos
                  </button>
                )}
              </div>
            </div>
          )}

          {status === 'error' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16, alignItems: 'center', padding: '16px 0' }}>
              <div className="payment-seal payment-seal--pending">
                <Package size={32} />
              </div>
              <h1 className="account-card__title">Pedido não localizado</h1>
              <p className="account-card__subtitle" style={{ maxWidth: '42ch' }}>
                {errorMsg || 'Se você acabou de efetuar o pagamento, chame nossa equipe no WhatsApp com o comprovante para acompanharmos juntos.'}
              </p>
              <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 10 }}>
                <a
                  href={buildWhatsAppUrl(whatsAppMessage)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn--whatsapp btn--full"
                >
                  <MessageCircle size={18} />
                  Acompanhar pelo WhatsApp
                </a>
                <button
                  type="button"
                  className="btn btn--outline btn--full"
                  onClick={() => onNavigate('/')}
                >
                  Voltar para a loja
                </button>
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
