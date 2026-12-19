import { headers } from 'next/headers';

/**
 * IP do visitante, informado pela hospedagem. `x-real-ip` vem primeiro porque é preenchido por
 * ela (Vercel); o começo do `x-forwarded-for` pode ter sido escrito pelo visitante.
 */
export function ipFromHeaders(h: Pick<Headers, 'get'>): string {
  return h.get('x-real-ip')?.trim() || h.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
}

export async function clientIp() {
  return ipFromHeaders(await headers());
}
