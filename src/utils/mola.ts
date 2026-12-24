/**
 * Mola amortecida. `omega` = velocidade (rad/s), `zeta` = amortecimento (< 1 balança).
 * Mesma conta de `stepSpring` do motor Liquid Glass UI (Bilal Abdullah Gürşen, MIT),
 * copiada para as barras não precisarem baixar o motor inteiro.
 */
export type Spring = { x: number; v: number };

/** Avança `dt` segundos. Devolve true enquanto a mola ainda se mexe. */
export function stepSpring(s: Spring, target: number, { omega, zeta }: { omega: number; zeta: number }, dt: number): boolean {
  const d = s.x - target;
  const e = Math.exp(-Math.min(zeta, 1) * omega * dt);
  if (zeta > 0.9995) {
    const b = s.v + omega * d;
    s.x = target + (d + b * dt) * e;
    s.v = (s.v - omega * b * dt) * e;
  } else {
    const wd = omega * Math.sqrt(1 - zeta * zeta);
    const b = (s.v + zeta * omega * d) / wd;
    const cos = Math.cos(wd * dt);
    const sin = Math.sin(wd * dt);
    const x = (d * cos + b * sin) * e;
    s.x = target + x;
    s.v = e * wd * (b * cos - d * sin) - zeta * omega * x;
  }
  const scale = Math.max(1, Math.abs(target));
  const settled = Math.abs(s.x - target) < 5e-4 * scale && Math.abs(s.v) < 0.005 * scale;
  if (settled) {
    s.x = target;
    s.v = 0;
  }
  return !settled;
}
