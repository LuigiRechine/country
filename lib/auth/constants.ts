// Constantes seguras para uso no proxy (sem importar banco ou Node).
export const SESSION_COOKIE = process.env.NODE_ENV === 'production' ? '__Host-session' : 'session';
export const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 dias
export const PRIVATE_PREFIXES = ['/minha-conta', '/pedidos', '/checkout', '/painel'] as const;
