import { useState, type FormEvent } from 'react';
import { ArrowLeft, ArrowRight, Loader2, MapPin } from 'lucide-react';
import { SAO_LUIS_BAIRROS } from '../data/bairros';
import { hapticTap } from '../hooks/useAndroidUX';
import { api, type UserProfile } from '../services/api';
import { formatCep, isSaoLuisCep } from '../utils/format';
import { LegalNote, PrivacyLink } from './LegalConsent';

/**
 * Passo antes do pagamento: pede só o que falta para entregar.
 * Salva na conta, que é de onde o servidor lê os dados ao criar o pedido.
 */
export function DeliveryStep({
  user,
  pickup,
  cartCep,
  onSaved,
  onBack,
}: {
  user: UserProfile;
  /** retirada na loja: basta o WhatsApp */
  pickup: boolean;
  cartCep: string;
  onSaved: (user: UserProfile) => void;
  onBack: () => void;
}) {
  const [phone, setPhone] = useState(user.phone);
  const [neighborhood, setNeighborhood] = useState(user.neighborhood);
  const [address, setAddress] = useState(user.address);
  const [cep, setCep] = useState(cartCep || user.cep);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError('');
    if (phone.replace(/\D/g, '').length < 10) return setError('Informe o WhatsApp com DDD.');
    if (!pickup) {
      if (neighborhood.trim().length < 2) return setError('Informe o bairro da entrega.');
      if (address.trim().length < 5) return setError('Informe a rua e o número da entrega.');
      if (cep && !isSaoLuisCep(cep)) return setError('Informe um CEP de São Luís — MA ou deixe em branco.');
    }
    setBusy(true);
    try {
      const res = await api.updateProfile(
        pickup
          ? { phone: phone.trim() }
          : { phone: phone.trim(), neighborhood: neighborhood.trim(), address: address.trim(), cep }
      );
      hapticTap(14);
      onSaved(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível salvar os dados.');
      setBusy(false);
    }
  }

  return (
    <div className="account-page">
      <header className="account-page__topbar">
        <div className="container account-page__topbar-inner">
          <button type="button" className="btn btn--outline btn--sm" onClick={onBack}>
            <ArrowLeft size={16} />
            Voltar para a loja
          </button>
        </div>
      </header>
      <main className="container account-page__main">
        <div className="account-card liquid-glass-sheet anim-hero-in">
          <div className="account-card__head">
            <div className="account-region-pill liquid-glass-pill">
              <MapPin size={13} />
              <span>Entrega em São Luís, MA</span>
            </div>
            <h1 className="account-card__title">{pickup ? 'Seu contato' : 'Onde entregamos?'}</h1>
            <p className="account-card__subtitle">
              {pickup
                ? 'Precisamos do seu WhatsApp para combinar a retirada. Depois vem o pagamento.'
                : 'Preencha uma vez. Os dados ficam salvos na sua conta para as próximas compras.'}
            </p>
          </div>

          {error && (
            <div className="auth-alert" role="alert">
              {error}
            </div>
          )}

          <form onSubmit={submit} className="account-form">
            <div>
              <label className="auth-label" htmlFor="ent-phone">
                WhatsApp com DDD *
              </label>
              <input
                id="ent-phone"
                required
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                className="text-input"
                placeholder="(98) 99999-9999"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
              />
            </div>

            {!pickup && (
              <>
                <div className="account-field-grid">
                  <div>
                    <label className="auth-label" htmlFor="ent-neighborhood">
                      Bairro *
                    </label>
                    <input
                      id="ent-neighborhood"
                      required
                      list="ent-bairros"
                      type="text"
                      className="text-input"
                      placeholder="Ex: Renascença, Cohama, Calhau..."
                      value={neighborhood}
                      onChange={(e) => setNeighborhood(e.target.value)}
                    />
                    <datalist id="ent-bairros">
                      {SAO_LUIS_BAIRROS.map((b) => (
                        <option key={b} value={b} />
                      ))}
                    </datalist>
                  </div>
                  <div>
                    <label className="auth-label" htmlFor="ent-cep">
                      CEP (opcional)
                    </label>
                    <input
                      id="ent-cep"
                      type="text"
                      inputMode="numeric"
                      autoComplete="postal-code"
                      className="text-input"
                      placeholder="65000-000"
                      value={cep}
                      onChange={(e) => setCep(formatCep(e.target.value))}
                    />
                  </div>
                </div>
                <div>
                  <label className="auth-label" htmlFor="ent-address">
                    Rua, número e ponto de referência *
                  </label>
                  <input
                    id="ent-address"
                    required
                    type="text"
                    autoComplete="street-address"
                    className="text-input"
                    placeholder="Ex: Rua das Flores, nº 120, próximo ao supermercado..."
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                  />
                </div>
              </>
            )}

            <button type="submit" disabled={busy} className="btn btn--primary btn--full" style={{ minHeight: 52 }}>
              {busy ? <Loader2 size={17} className="spin" /> : <ArrowRight size={17} />}
              Continuar para o pagamento
            </button>
            <LegalNote>
              Usamos estes dados só para combinar e fazer a sua entrega. Saiba mais na <PrivacyLink />.
            </LegalNote>
          </form>
        </div>
      </main>
    </div>
  );
}
