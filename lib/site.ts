/** Endereço público do site, sem barra no final. Não usa env() porque também roda no build. */
export function siteUrl(): string {
  const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  const raw = process.env.SITE_URL || (vercel ? `https://${vercel}` : 'http://localhost:3000');
  try {
    const url = new URL(raw);
    if (url.protocol === 'https:' || url.protocol === 'http:') return url.origin;
  } catch { /* cai no erro abaixo */ }
  throw new Error('SITE_URL inválida: use o endereço completo, ex.: https://www.exemplo.com.br');
}

export const absoluteUrl = (path: string) => `${siteUrl()}${path.startsWith('/') ? path : `/${path}`}`;
