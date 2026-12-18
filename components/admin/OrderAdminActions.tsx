'use client';

import { useActionState, useId } from 'react';
import { cancelOrderAction, resendOrderAction, validateOrderAction, type AdminActionState } from '@/app/actions/admin-orders';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Notice } from '@/components/ui/Notice';
import { formatBRL } from '@/lib/money';

interface Props {
  code: string;
  totalCents: number;
  itemCount: number;
  paid: boolean;
  erpConnected: boolean;
  canValidate: boolean;
  canResend: boolean;
  canCancel: boolean;
}

const initial: AdminActionState = {};

export default function OrderAdminActions({ code, totalCents, itemCount, paid, erpConnected, canValidate, canResend, canCancel }: Props) {
  const [validateState, validate] = useActionState(validateOrderAction, initial);
  const [resendState, resend] = useActionState(resendOrderAction, initial);
  const [cancelState, cancel] = useActionState(cancelOrderAction, initial);
  const reasonId = useId();
  const last = [validateState, resendState, cancelState].find((s) => s.message);
  const nothing = !canValidate && !canResend && !canCancel;

  return (
    <section className="admin-panel admin-actions" aria-labelledby="acoes-titulo">
      <h2 id="acoes-titulo" className="admin-panel__title">Ações</h2>

      {last?.message && <Notice tone={last.tone ?? (last.ok ? 'success' : 'danger')}>{last.message}</Notice>}

      {canValidate && (
        <p className="admin-actions__hint">Confira os itens, os valores e o endereço. Ao validar, o pedido passa para “Em preparação” e é enviado ao sistema da loja para baixar o estoque e emitir a nota.</p>
      )}
      {!erpConnected && !last?.message && (canValidate || canResend) && (
        <Notice tone="info">O sistema da loja ainda não está conectado ao site. A validação fica registrada e o envio pode ser repetido quando a conexão existir.</Notice>
      )}
      {nothing && <p className="admin-actions__hint">Nenhuma ação disponível para este pedido na situação atual.</p>}

      <div className="admin-actions__buttons">
        {canValidate && (
          <ConfirmDialog
            triggerLabel="Validar e enviar ao sistema da loja"
            title="Validar esta venda?"
            description={<>
              <p>O pedido <strong>{code}</strong> ({itemCount} {itemCount === 1 ? 'item' : 'itens'}, {formatBRL(totalCents)}) passa para “Em preparação”.</p>
              <p>{erpConnected ? 'Em seguida ele é enviado ao sistema da loja, que baixa o estoque e emite a nota fiscal.' : 'O envio ao sistema da loja fica pendente até a conexão existir.'}</p>
            </>}
            confirmLabel="Validar venda"
            pendingLabel="Validando…"
            action={validate}
            hidden={{ code }}
            result={validateState}
          />
        )}
        {canResend && (
          <ConfirmDialog
            triggerLabel="Enviar de novo ao sistema da loja"
            triggerVariant="secondary"
            title="Enviar de novo?"
            description={<p>O pedido <strong>{code}</strong> será enviado ao sistema da loja. Se ele já tiver chegado lá, nada é duplicado.</p>}
            confirmLabel="Enviar"
            pendingLabel="Enviando…"
            action={resend}
            hidden={{ code }}
            result={resendState}
          />
        )}
        {canCancel && (
          <ConfirmDialog
            triggerLabel="Cancelar pedido"
            triggerVariant="ghost"
            title="Cancelar este pedido?"
            description={<>
              <p>O pedido <strong>{code}</strong> será cancelado. Isso não pode ser desfeito.</p>
              {paid && <p><strong>O pagamento já foi aprovado:</strong> o reembolso não é automático; faça-o no painel do Mercado Pago.</p>}
            </>}
            confirmLabel="Cancelar pedido"
            confirmVariant="danger"
            pendingLabel="Cancelando…"
            action={cancel}
            hidden={{ code }}
            result={cancelState}
          >
            <div className="admin-field">
              <label htmlFor={reasonId}>Motivo do cancelamento (o cliente vê este texto)</label>
              <textarea id={reasonId} name="reason" required minLength={5} maxLength={300} rows={3} className="admin-input" />
            </div>
          </ConfirmDialog>
        )}
      </div>
    </section>
  );
}
