import { headers } from 'next/headers';

/** IP do cliente informado pelo proxy reverso. Atrás de um proxy confiável (Vercel, nginx) o primeiro valor é o do cliente. */
export async function clientIp() {
  const h = await headers();
  return h.get('x-forwarded-for')?.split(',')[0]?.trim() || h.get('x-real-ip') || 'unknown';
}
