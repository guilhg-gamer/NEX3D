import { lazy, useState, type ComponentType } from 'react';

const espera = (ms: number) => new Promise((r) => window.setTimeout(r, ms));

/**
 * Baixa um pedaço do site sem deixar a tela em branco se ele falhar. Acontece quando a loja é
 * atualizada com a página aberta (o arquivo antigo some) ou quando a internet cai: tenta de novo
 * e, se preciso, recarrega a página. No máximo 4 vezes em 2 minutos.
 */
export async function semFalta<T>(baixar: () => Promise<T>): Promise<T> {
  try {
    return await baixar();
  } catch (erro) {
    if (!navigator.onLine) await new Promise((r) => window.addEventListener('online', r, { once: true }));
    await espera(1200);
    try {
      return await baixar();
    } catch {
      let vezes: number[] = [];
      try {
        vezes = (JSON.parse(sessionStorage.getItem('nex3d_recarregou') || '[]') as number[]).filter((t) => Date.now() - t < 120_000);
        if (vezes.length >= 4) throw erro;
        sessionStorage.setItem('nex3d_recarregou', JSON.stringify([...vezes, Date.now()]));
      } catch {
        // sem onde contar as tentativas, melhor não arriscar um recarregamento sem fim
        throw erro;
      }
      await espera(1500);
      window.location.reload();
      return new Promise<T>(() => {});
    }
  }
}

/** Enfeite: se o arquivo não chegar, a página segue sem ele. */
export const enfeite = <P extends object>(baixar: () => Promise<ComponentType<P>>) =>
  lazy(() => baixar().then((C) => ({ default: C }), () => ({ default: (() => null) as ComponentType<P> })));

/**
 * Peça que não precisa vir na abertura da loja. `baixar()` adianta o arquivo quando a página
 * já está pronta; daí em diante ela aparece na hora, sem passar por tela de espera.
 */
export function preguica<P extends object>(carregar: () => Promise<ComponentType<P>>) {
  let pronta: ComponentType<P> | null = null;
  const baixar = () => carregar().then((C) => (pronta = C));
  const Espera = lazy(() => semFalta(baixar).then((C) => ({ default: C }))) as unknown as ComponentType<P>;

  function Preguica(props: P) {
    const [Peca] = useState<ComponentType<P>>(() => pronta ?? Espera);
    return <Peca {...props} />;
  }
  return Object.assign(Preguica, { baixar });
}

/** Chama `fazer` depois que a página abriu e o navegador ficou livre. Devolve o cancelamento. */
export function quandoSobrarTempo(fazer: () => void): () => void {
  let idle = 0;
  let timer = 0;
  const esperar = () => {
    if (typeof window.requestIdleCallback === 'function') idle = window.requestIdleCallback(fazer, { timeout: 2000 });
    else timer = window.setTimeout(fazer, 400);
  };
  if (document.readyState === 'complete') esperar();
  else window.addEventListener('load', esperar, { once: true });
  return () => {
    window.removeEventListener('load', esperar);
    window.clearTimeout(timer);
    if (idle) window.cancelIdleCallback(idle);
  };
}
