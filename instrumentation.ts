import type { Instrumentation } from 'next';

/** Erros do servidor que ninguém tratou. Usa o padrão da rota (sem parâmetros nem cabeçalhos). */
export const onRequestError: Instrumentation.onRequestError = async (error, request, context) => {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  const { reportError } = await import('@/lib/monitoring');
  await reportError(`${request.method} ${context.routePath} (${context.routeType})`, error);
};
