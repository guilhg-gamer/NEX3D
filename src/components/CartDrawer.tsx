import { useEffect, useState } from 'react';
import {
  ArrowRight,
  Loader2,
  Lock,
  MessageCircle,
  ShoppingBag,
  Tag,
  Trash2,
  Truck,
  UserPlus,
  X,
} from 'lucide-react';
import { STORE_CONFIG } from '../data/storeConfig';
import { useAnimatedPresence } from '../hooks/useAnimatedPresence';
import type { UserProfile } from '../services/api';
import type { CartItem, ShippingOption } from '../types';
import {
  buildWhatsAppUrl,
  estimateShippingByCep,
  formatBRL,
  formatCep,
  getPixPrice,
  isSaoLuisCep,
} from '../utils/format';
import { LiquidGlass } from './LiquidGlass';

interface CartDrawerProps {
  open: boolean;
  user: UserProfile | null;
  items: CartItem[];
  checkingOut?: boolean;
  onClose: () => void;
  onUpdateQty: (cartKey: string, delta: number) => void;
  onRemoveItem: (cartKey: string) => void;
  onRequireAuth: (
    target: '/criar-conta' | '/entrar',
    summary: {
      subtotal: number;
      couponCode: string | null;
      couponDiscount: number;
      shipping: ShippingOption | null;
      cep: string;
      total: number;
    }
  ) => void;
  onProceedCheckout: (summary: {
    subtotal: number;
    couponCode: string | null;
    couponDiscount: number;
    shipping: ShippingOption | null;
    cep: string;
    total: number;
  }) => void;
  onNotify: (msg: string) => void;
}

export function CartDrawer({
  open,
  user,
  items,
  checkingOut = false,
  onClose,
  onUpdateQty,
  onRemoveItem,
  onRequireAuth,
  onProceedCheckout,
  onNotify,
}: CartDrawerProps) {
  const { rendered, phase } = useAnimatedPresence(open, 380);
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<string | null>(null);
  const [cep, setCep] = useState('');
  const [selectedShippingId, setSelectedShippingId] = useState<string>('pac');

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  if (!rendered) return null;

  const subtotal = items.reduce((acc, item) => acc + item.unitPrice * item.quantity, 0);
  const couponRule = appliedCoupon ? STORE_CONFIG.coupons[appliedCoupon] : null;
  const couponDiscount = couponRule ? subtotal * couponRule.discountRate : 0;
  const discountedSubtotal = Math.max(0, subtotal - couponDiscount);

  const freeShippingRemaining = Math.max(
    0,
    STORE_CONFIG.freeShippingThreshold - discountedSubtotal
  );
  const freeShippingProgress = Math.min(
    100,
    (discountedSubtotal / STORE_CONFIG.freeShippingThreshold) * 100
  );

  const cepDigits = cep.replace(/\D/g, '');
  const isOutsideArea = cepDigits.length === 8 && !isSaoLuisCep(cepDigits);
  const shippingOptions = estimateShippingByCep(
    cep,
    discountedSubtotal,
    Boolean(couponRule?.freeShipping)
  );
  const activeShipping =
    shippingOptions.find((s) => s.id === selectedShippingId) ?? shippingOptions[0] ?? null;

  const total = discountedSubtotal + (activeShipping?.price ?? 0);
  const pixTotal = getPixPrice(discountedSubtotal) + (activeShipping?.price ?? 0);

  function handleApplyCoupon() {
    const code = couponInput.trim().toUpperCase();
    if (!code) return;
    const rule = STORE_CONFIG.coupons[code];
    if (rule) {
      setAppliedCoupon(code);
      setCouponInput('');
      onNotify(`Cupom ${code} aplicado: ${rule.label}`);
    } else {
      onNotify('Cupom inválido. Tente NEX10 ou FRETEZERO.');
    }
  }

  const whatsappSummary = [
    'Olá NEX3D! Quero finalizar este pedido da loja:',
    '',
    ...items.map(
      (i) =>
        `• ${i.quantity}x ${i.name} (${i.colorName} | ${i.sizeLabel} | ${i.finishLabel}) — ${formatBRL(
          i.unitPrice * i.quantity
        )}`
    ),
    '',
    appliedCoupon ? `Cupom: ${appliedCoupon} (-${formatBRL(couponDiscount)})` : '',
    activeShipping
      ? `Frete (${activeShipping.label} · CEP ${cep}): ${
          activeShipping.price === 0 ? 'GRÁTIS' : formatBRL(activeShipping.price)
        }`
      : '',
    `Total no Cartão: ${formatBRL(total)}`,
    `Total no Pix (5% OFF): ${formatBRL(pixTotal)}`,
  ]
    .filter(Boolean)
    .join('\n');

  return (
    <div
      className="drawer-backdrop"
      data-state={phase}
      role="dialog"
      aria-modal="true"
      aria-label="Sacola de compras NEX3D"
      onClick={onClose}
    >
      <div
        className="drawer-panel liquid-glass-sheet"
        data-state={phase}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sheet-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <ShoppingBag size={19} color="#00AEFF" />
            <h2 style={{ fontFamily: 'var(--font-display)', fontSize: '1.08rem', fontWeight: 700 }}>
              Sua sacola ({items.reduce((a, b) => a + b.quantity, 0)})
            </h2>
          </div>
          <button type="button" className="wish-btn" onClick={onClose} aria-label="Fechar sacola">
            <X size={18} />
          </button>
        </div>

        {items.length > 0 && (
          <div className="free-ship-bar">
            {freeShippingRemaining === 0 || couponRule?.freeShipping ? (
              <span style={{ color: 'var(--success)', fontWeight: 600 }}>
                Parabéns! Você desbloqueou Frete Grátis para este pedido.
              </span>
            ) : (
              <span>
                Faltam <strong>{formatBRL(freeShippingRemaining)}</strong> para{' '}
                <strong>frete grátis</strong>
              </span>
            )}
            <div className="free-ship-bar__track">
              <div
                className="free-ship-bar__fill"
                style={{
                  width: `${couponRule?.freeShipping ? 100 : freeShippingProgress}%`,
                  background:
                    freeShippingRemaining === 0 || couponRule?.freeShipping
                      ? 'var(--success)'
                      : 'var(--grad-camada)',
                }}
              />
            </div>
          </div>
        )}

        <div className="sheet-body">
          {items.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '56px 16px' }}>
              <div
                className="liquid-glass-tile"
                style={{
                  width: 64,
                  height: 64,
                  borderRadius: 18,
                  display: 'grid',
                  placeItems: 'center',
                  margin: '0 auto 14px',
                  color: 'var(--nex-cyan)',
                }}
              >
                <ShoppingBag size={26} />
              </div>
              <h3 style={{ fontFamily: 'var(--font-display)', fontSize: '1.1rem' }}>
                Sua sacola está vazia
              </h3>
              <p style={{ fontSize: '0.86rem', color: 'var(--ink-muted)', marginTop: 6 }}>
                Explore nossa coleção de objetos impressos em 3D ou crie uma peça sob medida.
              </p>
              <button data-glass-host=""
                type="button"
                className="btn btn--primary"
                style={{ marginTop: 18 }}
                onClick={onClose}
              ><LiquidGlass kind="cor" />
                Ver o catálogo
              </button>
            </div>
          ) : (
            <>
              <div>
                {items.map((item, idx) => (
                  <div
                    key={item.cartKey}
                    className="cart-item anim-item-enter"
                    style={{ animationDelay: `${Math.min(idx * 45, 220)}ms` }}
                  >
                    <img src={item.image} alt={item.name} className="cart-item__img" />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'flex-start',
                          gap: 8,
                        }}
                      >
                        <h4
                          style={{
                            fontFamily: 'var(--font-display)',
                            fontSize: '0.92rem',
                            fontWeight: 700,
                            lineHeight: 1.25,
                          }}
                        >
                          {item.name}
                        </h4>
                        <button
                          type="button"
                          onClick={() => onRemoveItem(item.cartKey)}
                          style={{ color: 'var(--ink-muted)', padding: 4 }}
                          aria-label={`Remover ${item.name}`}
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>

                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 6,
                          flexWrap: 'wrap',
                          fontSize: '0.74rem',
                          color: 'var(--ink-muted)',
                          marginTop: 4,
                        }}
                      >
                        <span
                          style={{
                            width: 10,
                            height: 10,
                            borderRadius: '50%',
                            background: item.colorHex,
                            border: '1px solid rgba(255,255,255,0.28)',
                            display: 'inline-block',
                          }}
                        />
                        <span>
                          {item.colorName} · {item.sizeLabel} · {item.finishLabel}
                        </span>
                      </div>

                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          marginTop: 10,
                        }}
                      >
                        <div className="qty-stepper">
                          <button
                            type="button"
                            onClick={() => onUpdateQty(item.cartKey, -1)}
                            aria-label="Diminuir quantidade"
                          >
                            −
                          </button>
                          <span key={item.quantity} className="anim-fade-soft">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => onUpdateQty(item.cartKey, 1)}
                            aria-label="Aumentar quantidade"
                          >
                            +
                          </button>
                        </div>

                        <strong
                          key={item.unitPrice * item.quantity}
                          className="anim-fade-soft"
                          style={{ fontFamily: 'var(--font-brand)', fontSize: '0.84rem' }}
                        >
                          {formatBRL(item.unitPrice * item.quantity)}
                        </strong>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <div style={{ marginTop: 18 }}>
                <label
                  htmlFor="coupon-input"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                    fontSize: '0.78rem',
                    fontWeight: 600,
                    marginBottom: 6,
                  }}
                >
                  <Tag size={14} color="#00AEFF" /> Cupom de Desconto (ex: NEX10)
                </label>
                <div className="inline-input-row">
                  <input
                    id="coupon-input"
                    type="text"
                    className="text-input"
                    value={couponInput}
                    onChange={(e) => setCouponInput(e.target.value)}
                    placeholder="Digite seu cupom"
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleApplyCoupon();
                    }}
                  />
                  <button
                    type="button"
                    className="btn btn--outline btn--sm"
                    onClick={handleApplyCoupon}
                  >
                    Aplicar
                  </button>
                </div>
                {appliedCoupon && (
                  <div
                    className="anim-fade-soft"
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      fontSize: '0.78rem',
                      color: 'var(--success)',
                      marginTop: 6,
                    }}
                  >
                    <span>
                      Cupom <strong>{appliedCoupon}</strong> ativo
                    </span>
                    <button
                      type="button"
                      onClick={() => setAppliedCoupon(null)}
                      style={{ color: 'var(--ink-muted)', textDecoration: 'underline' }}
                    >
                      Remover
                    </button>
                  </div>
                )}
              </div>

              <div style={{ marginTop: 16 }}>
                <label
                  htmlFor="cep-input"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                    fontSize: '0.78rem',
                    fontWeight: 600,
                    marginBottom: 6,
                  }}
                >
                  <Truck size={14} color="#00AEFF" /> Entrega em São Luís — MA (CEP)
                </label>
                <input
                  id="cep-input"
                  type="text"
                  inputMode="numeric"
                  className="text-input"
                  value={cep}
                  onChange={(e) => setCep(formatCep(e.target.value))}
                  placeholder="Ex: 65000-000 (São Luís — MA)"
                />
                {isOutsideArea && (
                  <div className="auth-alert anim-fade-soft" style={{ marginTop: 8 }}>
                    No momento vendemos e entregamos <strong>somente em São Luís — MA</strong>{' '}
                    (CEPs 65000-000 a 65199-999). Em breve atenderemos outras regiões!
                  </div>
                )}
                {shippingOptions.length > 0 && (
                  <div
                    className="anim-fade-soft"
                    style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 8 }}
                  >
                    {shippingOptions.map((opt) => {
                      const active = opt.id === activeShipping?.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          className={`shipping-option-btn ${active ? 'shipping-option-btn--active' : ''}`}
                          onClick={() => setSelectedShippingId(opt.id)}
                        >
                          <div>
                            <div style={{ fontWeight: 600, fontSize: '0.82rem' }}>{opt.label}</div>
                            <div style={{ fontSize: '0.72rem', color: 'var(--ink-muted)' }}>
                              {opt.eta}
                            </div>
                          </div>
                          <strong
                            style={{
                              fontSize: '0.84rem',
                              color: opt.price === 0 ? 'var(--success)' : 'var(--ink-primary)',
                            }}
                          >
                            {opt.price === 0 ? 'GRÁTIS' : formatBRL(opt.price)}
                          </strong>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        {items.length > 0 && (
          <div className="sheet-footer">
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: 5,
                fontSize: '0.84rem',
                marginBottom: 12,
              }}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  color: 'var(--ink-secondary)',
                }}
              >
                <span>Subtotal</span>
                <span>{formatBRL(subtotal)}</span>
              </div>
              {couponDiscount > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--success)' }}>
                  <span>Desconto ({appliedCoupon})</span>
                  <span>−{formatBRL(couponDiscount)}</span>
                </div>
              )}
              {activeShipping && (
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    color: 'var(--ink-secondary)',
                  }}
                >
                  <span>Frete ({activeShipping.label})</span>
                  <span>
                    {activeShipping.price === 0 ? 'Grátis' : formatBRL(activeShipping.price)}
                  </span>
                </div>
              )}
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'baseline',
                  paddingTop: 8,
                  borderTop: '1px solid var(--border-subtle)',
                }}
              >
                <strong>Total</strong>
                <div style={{ textAlign: 'right' }}>
                  <div
                    key={total}
                    className="anim-fade-soft"
                    style={{ fontFamily: 'var(--font-brand)', fontSize: '1.04rem', fontWeight: 700 }}
                  >
                    {formatBRL(total)}
                  </div>
                  <div style={{ fontSize: '0.76rem', fontWeight: 600, color: 'var(--success)' }}>
                    ou {formatBRL(pixTotal)} no Pix (5% OFF)
                  </div>
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {user ? (
                <>
                  <button data-glass-host=""
                    type="button"
                    disabled={checkingOut}
                    className="btn btn--primary btn--full"
                    onClick={() =>
                      onProceedCheckout({
                        subtotal,
                        couponCode: appliedCoupon,
                        couponDiscount,
                        shipping: activeShipping,
                        cep,
                        total,
                      })
                    }
                  ><LiquidGlass kind="cor" />
                    {checkingOut ? (
                      <>
                        <Loader2 size={17} className="spin" />
                        Indo para o pagamento...
                      </>
                    ) : (
                      <>
                        Pagar agora
                        <ArrowRight size={17} />
                      </>
                    )}
                  </button>

                  <a
                    href={buildWhatsAppUrl(whatsappSummary)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn btn--outline btn--full btn--sm"
                  >
                    <MessageCircle size={15} color="#22C55E" />
                    Fechar direto no WhatsApp
                  </a>
                </>
              ) : (
                <>
                  <div className="checkout-lock-banner">
                    <Lock size={14} color="#00AEFF" style={{ flexShrink: 0 }} />
                    <span>É obrigatório criar uma conta ou entrar para concluir a compra.</span>
                  </div>
                  <button data-glass-host=""
                    type="button"
                    className="btn btn--primary btn--full"
                    onClick={() =>
                      onRequireAuth('/criar-conta', {
                        subtotal,
                        couponCode: appliedCoupon,
                        couponDiscount,
                        shipping: activeShipping,
                        cep,
                        total,
                      })
                    }
                  ><LiquidGlass kind="cor" />
                    <UserPlus size={17} />
                    Criar conta para comprar
                    <ArrowRight size={16} />
                  </button>
                  <button
                    type="button"
                    className="btn btn--outline btn--full btn--sm"
                    onClick={() =>
                      onRequireAuth('/entrar', {
                        subtotal,
                        couponCode: appliedCoupon,
                        couponDiscount,
                        shipping: activeShipping,
                        cep,
                        total,
                      })
                    }
                  >
                    Já tenho conta · Entrar
                  </button>
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
