import type { ReactNode } from 'react';

// Abre em outra aba para a pessoa não perder o que já digitou no formulário.
function DocLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noopener">
      {children}
      <span className="sr-only"> (abre em outra aba)</span>
    </a>
  );
}
export const PrivacyLink = () => <DocLink href="/privacidade">Política de Privacidade</DocLink>;
export const TermsLink = () => <DocLink href="/termos">Termos de Uso</DocLink>;

/** Caixa de aceite obrigatória. Sempre começa desmarcada. */
export function LegalConsent({
  id,
  checked,
  onChange,
  children,
}: {
  id: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  children: ReactNode;
}) {
  return (
    <div className="legal-consent">
      <input id={id} type="checkbox" required checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <label htmlFor={id}>{children}</label>
    </div>
  );
}

/** Aviso curto para formulários que não criam um uso novo de dados. */
export function LegalNote({ children }: { children: ReactNode }) {
  return <p className="legal-note">{children}</p>;
}
