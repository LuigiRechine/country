import { handleMercadoPagoNotification, notificationFingerprint } from '@/lib/services/online-payment-service';

export const dynamic = 'force-dynamic';

/**
 * POST /api/webhooks/mercadopago — notificações do tópico "Order (Mercado Pago)".
 * A assinatura (`x-signature`) é validada; o estado é sempre consultado na API do gateway.
 * Nunca registra o corpo da notificação, só um identificador curto.
 */
export async function POST(request: Request) {
  const rawBody = await request.text();
  const url = new URL(request.url);
  let outcome;
  try {
    outcome = await handleMercadoPagoNotification({
      rawBody,
      signatureHeader: request.headers.get('x-signature'),
      requestId: request.headers.get('x-request-id'),
      queryDataId: url.searchParams.get('data.id'),
    });
  } catch (error) {
    console.error(`[webhook mp ${notificationFingerprint(rawBody)}] erro ao processar`, error instanceof Error ? error.message : 'erro');
    // 500: o gateway reenvia; o evento que falhou pode ser reprocessado.
    return new Response(null, { status: 500, headers: { 'Cache-Control': 'no-store' } });
  }
  if (outcome.httpStatus >= 400) console.warn(`[webhook mp ${notificationFingerprint(rawBody)}] ${outcome.httpStatus} ${outcome.result}`);
  return Response.json({ received: outcome.httpStatus < 300, result: outcome.result }, { status: outcome.httpStatus, headers: { 'Cache-Control': 'no-store' } });
}
