'use client';

import { useActionState } from 'react';
import { saveWhatsAppOptInAction } from '@/app/actions/account';
import Field from '@/components/auth/Field';
import { Button } from '@/components/ui/Button';
import type { FormState } from '@/lib/forms';

/** Convite opcional no checkout, para quem ainda não autorizou os avisos. Não interfere no pedido. */
export default function CheckoutWhatsAppOptIn({ phone }: { phone: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(saveWhatsAppOptInAction, {});
  return (
    <section className="checkout-optin" aria-labelledby="optin-titulo">
      <h2 id="optin-titulo">Avisos pelo WhatsApp (opcional)</h2>
      {state.ok ? <p className="form-message form-message--ok" role="status">{state.message}</p> : (
        <form action={action} className="checkout-optin__form" noValidate>
          <Field id="optin-phone" label="WhatsApp com DDD" error={state.fieldErrors?.phone}>
            <input id="optin-phone" name="phone" type="tel" autoComplete="tel" placeholder="(11) 98765-4321" defaultValue={state.values?.phone ?? phone} />
          </Field>
          <p className="checkout-optin__hint">Ao ativar, você autoriza a Estação Country a enviar avisos dos seus pedidos para este número. Dá para desativar em Minha Conta.</p>
          <Button type="submit" variant="secondary" loading={pending} loadingLabel="Ativando…">Ativar avisos</Button>
        </form>
      )}
    </section>
  );
}
