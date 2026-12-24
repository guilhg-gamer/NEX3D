/**
 * GSAP sob demanda: baixa depois que a página já apareceu e só anima transform/opacity.
 * Quem pede "menos movimento" no aparelho recebe null e tudo troca na hora, sem animação.
 */
type Gsap = (typeof import('gsap'))['gsap'];

let pending: Promise<Gsap | null> | null = null;

export function prefersCalm(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function loadGsap(): Promise<Gsap | null> {
  if (prefersCalm()) return Promise.resolve(null);
  pending ??= import('gsap')
    .then((m) => m.gsap)
    .catch(() => {
      pending = null;
      return null;
    });
  return pending;
}

/** Chama `onChange` quando o elemento entra ou sai da tela. Devolve a função que desliga. */
export function watchInView(
  el: Element,
  onChange: (visible: boolean) => void,
  threshold = 0.35
): () => void {
  const io = new IntersectionObserver(([entry]) => onChange(entry.isIntersecting), { threshold });
  io.observe(el);
  return () => io.disconnect();
}
