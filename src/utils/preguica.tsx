import { lazy, useState, type ComponentType } from 'react';

/**
 * Peça que não precisa vir na abertura da loja. `baixar()` adianta o arquivo quando a página
 * já está pronta; daí em diante ela aparece na hora, sem passar por tela de espera.
 */
export function preguica<P extends object>(carregar: () => Promise<ComponentType<P>>) {
  let pronta: ComponentType<P> | null = null;
  const baixar = () => carregar().then((C) => (pronta = C));

  const Espera = lazy(() =>
    baixar()
      .catch(async (erro) => {
        // O site foi atualizado com a página aberta e o arquivo antigo sumiu: recarrega uma vez.
        const chave = 'nex3d_recarregou';
        const ultima = Number(sessionStorage.getItem(chave) || 0);
        if (!navigator.onLine || Date.now() - ultima < 60_000) throw erro;
        sessionStorage.setItem(chave, String(Date.now()));
        window.location.reload();
        return new Promise<ComponentType<P>>(() => {});
      })
      .then((C) => ({ default: C }))
  ) as unknown as ComponentType<P>;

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
