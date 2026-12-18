'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Script from 'next/script';
import { useRouter } from 'next/navigation';
import { payWithCardAction, refreshPaymentAction, startPixPaymentAction, type PaymentActionResult } from '@/app/actions/payments';
import type { PaymentPanel } from '@/lib/services/online-payment-service';
import { formatBRL } from '@/lib/money';
import { formatDateTime } from '@/lib/format';
import { COMMERCE } from '@/config/commerce';

// SDK oficial do formulário seguro de cartão (os dados do cartão nunca passam pelo nosso servidor).
const SDK_URL = 'https://sdk.mercadopago.com/js/v2';
const POLL_MS = 5_000;
const POLL_LIMIT_MS = 15 * 60_000;

interface BrickController { unmount: () => void }
interface CardFormData {
  token: string;
  payment_method_id: string;
  installments: number;
  payer: { email: string; identification?: { type: string; number: string } };
}
declare global {
  interface Window {
    MercadoPago?: new (publicKey: string, options?: { locale?: string }) => {
      bricks: () => { create: (name: 'cardPayment', containerId: string, settings: unknown) => Promise<BrickController> };
    };
  }
}

const STATUS_TEXT: Record<string, string> = {
  APPROVED: 'Pagamento confirmado! Obrigado pela compra.',
  IN_PROCESS: 'Pagamento em análise. Avisaremos aqui assim que houver uma resposta.',
  REJECTED: 'O pagamento não foi aprovado. Confira os dados e tente novamente.',
  CANCELLED: 'O pagamento anterior foi cancelado ou expirou. Você pode tentar novamente.',
  REFUNDED: 'Pagamento reembolsado.',
};

export default function OrderPayment({ code, initialPanel, publicKey }: { code: string; initialPanel: PaymentPanel; publicKey: string | null }) {
  const router = useRouter();
  const [panel, setPanel] = useState(initialPanel);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const apply = useCallback((result: PaymentActionResult) => {
    if (!result.ok) {
      if (result.code === 'UNAUTHENTICATED') { router.push(`/login?next=/pedidos/${code}`); return; }
      setError(result.error);
      return;
    }
    setError(null);
    setPanel(result.panel);
    if (result.panel.paymentStatus === 'APPROVED') router.refresh();
  }, [code, router]);

  const attemptStatus = panel.attempt?.status ?? null;
  const waiting = attemptStatus === 'PENDING' || attemptStatus === 'IN_PROCESS';

  // Consulta periódica enquanto o pagamento estiver pendente (o servidor limita a frequência).
  useEffect(() => {
    if (!waiting) return;
    const started = Date.now();
    const id = setInterval(async () => {
      if (Date.now() - started > POLL_LIMIT_MS) { clearInterval(id); return; }
      apply(await refreshPaymentAction(code));
    }, POLL_MS);
    return () => clearInterval(id);
  }, [waiting, code, apply]);

  if (panel.paymentStatus === 'APPROVED') {
    return <section className="order-section order-payment" aria-live="polite"><p className="order-banner" role="status">{STATUS_TEXT.APPROVED}</p></section>;
  }

  return (
    <section className="order-section order-payment" aria-live="polite">
      <h2>Pagamento</h2>
      <p className="order-payment-amount">Total a pagar: <strong>{formatBRL(panel.amountCents)}</strong></p>
      {attemptStatus && attemptStatus !== 'PENDING' && STATUS_TEXT[attemptStatus] && (
        <p className={`order-payment-status order-payment-status--${attemptStatus.toLowerCase()}`} role="status">
          {panel.attempt?.failureReason === 'REVIEW' ? 'Pagamento recebido e em conferência pela loja.' : STATUS_TEXT[attemptStatus]}
        </p>
      )}
      {error && <p className="order-payment-error" role="alert">{error}</p>}

      {panel.method === 'PIX'
        ? <PixBox panel={panel} busy={busy} onGenerate={async () => { setBusy(true); apply(await startPixPaymentAction(code)); setBusy(false); }} />
        : publicKey
          ? <CardBox code={code} amountCents={panel.amountCents} publicKey={publicKey} blocked={attemptStatus === 'IN_PROCESS'} onResult={apply} />
          : <p className="order-payment-error">O pagamento com cartão está indisponível no momento.</p>}
    </section>
  );
}

function PixBox({ panel, busy, onGenerate }: { panel: PaymentPanel; busy: boolean; onGenerate: () => void }) {
  const [copied, setCopied] = useState(false);
  const pix = panel.attempt?.status === 'PENDING' ? panel.attempt.pix : null;

  if (!pix?.qrCode) {
    return (
      <div className="order-payment-pix">
        <p>Pague via PIX com o desconto já aplicado. O código é gerado na hora e a confirmação aparece aqui automaticamente.</p>
        <button type="button" className="order-cta" onClick={onGenerate} disabled={busy}>{busy ? 'Gerando…' : 'Gerar código PIX'}</button>
      </div>
    );
  }

  return (
    <div className="order-payment-pix">
      {pix.qrCodeBase64 && (
        // eslint-disable-next-line @next/next/no-img-element -- imagem em base64 gerada pelo serviço de pagamento
        <img className="order-payment-qr" src={`data:image/png;base64,${pix.qrCodeBase64}`} alt="QR Code PIX do pedido" width={220} height={220} />
      )}
      <label className="order-payment-copy">
        <span>PIX copia e cola</span>
        <textarea readOnly value={pix.qrCode} rows={3} onFocus={(e) => e.currentTarget.select()} />
      </label>
      <button type="button" className="order-cta" onClick={async () => { await navigator.clipboard.writeText(pix.qrCode!); setCopied(true); }}>
        {copied ? 'Código copiado' : 'Copiar código'}
      </button>
      {pix.expiresAt && <p className="order-payment-note">Válido até {formatDateTime(new Date(pix.expiresAt))}.</p>}
      <p className="order-payment-note">Aguardando o pagamento. Esta página se atualiza sozinha.</p>
    </div>
  );
}

function CardBox({ code, amountCents, publicKey, blocked, onResult }: {
  code: string; amountCents: number; publicKey: string; blocked: boolean; onResult: (r: PaymentActionResult) => void;
}) {
  const [sdkReady, setSdkReady] = useState(typeof window !== 'undefined' && Boolean(window.MercadoPago));
  const controller = useRef<BrickController | null>(null);
  const containerId = 'card-payment-brick';

  useEffect(() => {
    if (!sdkReady || blocked || !window.MercadoPago) return;
    let cancelled = false;
    const mp = new window.MercadoPago(publicKey, { locale: 'pt-BR' });
    mp.bricks().create('cardPayment', containerId, {
      initialization: { amount: amountCents / 100 },
      customization: {
        // A loja não aceita débito: o título padrão do formulário mencionaria os dois.
        visual: { texts: { formTitle: 'Cartão de crédito' } },
        paymentMethods: {
          minInstallments: 1,
          maxInstallments: COMMERCE.maxCardInstallments,
          // Somente cartão de crédito (RN-006).
          types: { excluded: ['debit_card', 'prepaid_card'] },
        },
      },
      callbacks: {
        onReady: () => {},
        onError: () => {},
        // Envia só o token e os dados do formulário; o valor é definido pelo servidor.
        onSubmit: async (formData: CardFormData, additionalData?: { paymentTypeId?: string }) => {
          const result = await payWithCardAction(code, {
            token: formData.token,
            paymentMethodId: formData.payment_method_id,
            paymentTypeId: additionalData?.paymentTypeId ?? 'credit_card',
            installments: formData.installments,
            payer: { email: formData.payer?.email, identification: formData.payer?.identification },
          });
          onResult(result);
          if (!result.ok) throw new Error(result.code); // o formulário mostra o erro e permite tentar de novo
        },
      },
    }).then((c) => { if (cancelled) c.unmount(); else controller.current = c; }).catch(() => {});
    return () => { cancelled = true; controller.current?.unmount(); controller.current = null; };
  }, [sdkReady, blocked, publicKey, amountCents, code, onResult]);

  return (
    <div className="order-payment-card">
      <Script src={SDK_URL} strategy="afterInteractive" onReady={() => setSdkReady(true)} />
      <p>Pagamento com cartão de crédito em até {COMMERCE.maxCardInstallments}x. As condições de cada parcela aparecem no formulário.</p>
      {blocked ? <p className="order-payment-note">Há um pagamento em análise para este pedido.</p> : <div id={containerId} />}
    </div>
  );
}
