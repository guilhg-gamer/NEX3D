import { useEffect, useState } from 'react';
import { CalendarClock, X } from 'lucide-react';
import { STORE_CONFIG } from '../data/storeConfig';
import { useAnimatedPresence } from '../hooks/useAnimatedPresence';
import { daysUntilLaunch } from '../utils/launch';
import { LiquidGlass } from './LiquidGlass';

const DISMISS_KEY = 'nex3d_launch_notice_closed';

/**
 * Barra de inauguração (mesmo lugar e estilo do cupom de boas-vindas): avisa que o site
 * está só para ver e conta os dias até a abertura. Fechar vale só para esta visita.
 */
export function LaunchNotice({ enabled }: { enabled: boolean }) {
  const [open, setOpen] = useState(false);
  const presence = useAnimatedPresence(open, 340);
  const days = daysUntilLaunch();

  useEffect(() => {
    if (!enabled) {
      setOpen(false);
      return;
    }
    try {
      if (sessionStorage.getItem(DISMISS_KEY)) return;
    } catch {
      // segue mostrando
    }
    const t = window.setTimeout(() => setOpen(true), 900);
    return () => window.clearTimeout(t);
  }, [enabled]);

  function dismiss() {
    setOpen(false);
    try {
      sessionStorage.setItem(DISMISS_KEY, '1');
    } catch {
      // ignora
    }
  }

  if (!presence.rendered) return null;

  const when = days <= 0 ? 'é hoje!' : days === 1 ? 'falta 1 dia' : `faltam ${days} dias`;

  return (
    <aside
      className="welcome-coupon launch-notice liquid-glass-sheet"
      data-state={presence.phase}
      role="status"
      aria-label="Aviso de inauguração"
      data-glass-host=""
    >
      <LiquidGlass kind="barra" />
      <button type="button" className="welcome-coupon__close" onClick={dismiss} aria-label="Fechar">
        <X size={16} />
      </button>
      <span className="welcome-coupon__icon launch-notice__icon">
        <CalendarClock size={20} />
      </span>
      <div className="welcome-coupon__text">
        <strong>Inauguração dia {STORE_CONFIG.launchLabel}</strong>
        <span>
          Compras liberadas na abertura · <b>{when}</b>
        </span>
      </div>
    </aside>
  );
}
