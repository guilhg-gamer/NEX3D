import { STORE_CONFIG } from '../data/storeConfig';

/** Instante da inauguração (ms). Antes dele ninguém compra: o site fica só para ver. */
export const LAUNCH_AT_MS = Date.parse(STORE_CONFIG.launchAt);

export function isStoreOpen(now = Date.now()): boolean {
  return !Number.isFinite(LAUNCH_AT_MS) || now >= LAUNCH_AT_MS;
}

/** Dias que faltam (arredondado para cima; 0 no próprio dia). */
export function daysUntilLaunch(now = Date.now()): number {
  return Math.max(0, Math.ceil((LAUNCH_AT_MS - now) / 86_400_000));
}

export const LAUNCH_BLOCKED_MESSAGE = `As compras abrem no dia ${STORE_CONFIG.launchLabel}, na inauguração da NEX3D. Até lá, fique à vontade para conhecer as peças!`;
