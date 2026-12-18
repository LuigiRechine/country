'use client';

import { useEffect, useId, useRef, type ReactNode } from 'react';
import { useFormStatus } from 'react-dom';
import { Button, type ButtonVariant } from '@/components/ui/Button';
import '@/styles/ui-dialog.css';

interface ConfirmDialogProps {
  triggerLabel: string;
  triggerVariant?: ButtonVariant;
  title: string;
  /** O que vai acontecer, dito com clareza. */
  description: ReactNode;
  confirmLabel: string;
  confirmVariant?: ButtonVariant;
  pendingLabel?: string;
  /** Server Action (de useActionState) executada ao confirmar. */
  action: (formData: FormData) => void;
  /** Campos ocultos enviados junto (ex.: o código do pedido). */
  hidden?: Record<string, string>;
  /** Campos extras dentro do formulário (ex.: motivo). */
  children?: ReactNode;
  /** Muda a cada resposta da ação; a janela fecha quando a resposta chega. */
  result?: unknown;
  disabled?: boolean;
}

function ConfirmButton({ label, pendingLabel, variant }: { label: string; pendingLabel?: string; variant: ButtonVariant }) {
  const { pending } = useFormStatus();
  return <Button type="submit" variant={variant} loading={pending} loadingLabel={pendingLabel}>{label}</Button>;
}

/** Confirmação para ações que mudam o pedido ou enviam algo para fora. Usa <dialog> nativo (foco e Esc). */
export function ConfirmDialog({
  triggerLabel, triggerVariant = 'primary', title, description, confirmLabel, confirmVariant = 'primary', pendingLabel,
  action, hidden = {}, children, result, disabled,
}: ConfirmDialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descId = useId();

  useEffect(() => {
    if (result !== undefined) ref.current?.close();
  }, [result]);

  return (
    <>
      <Button variant={triggerVariant} onClick={() => ref.current?.showModal()} disabled={disabled}>{triggerLabel}</Button>
      <dialog ref={ref} className="ui-dialog" aria-labelledby={titleId} aria-describedby={descId}>
        <form action={action} className="ui-dialog__form">
          <h2 id={titleId} className="ui-dialog__title">{title}</h2>
          <div id={descId} className="ui-dialog__description">{description}</div>
          {Object.entries(hidden).map(([name, value]) => <input key={name} type="hidden" name={name} value={value} />)}
          {children}
          <div className="ui-dialog__actions">
            <Button variant="secondary" onClick={() => ref.current?.close()}>Voltar</Button>
            <ConfirmButton label={confirmLabel} pendingLabel={pendingLabel} variant={confirmVariant} />
          </div>
        </form>
      </dialog>
    </>
  );
}
