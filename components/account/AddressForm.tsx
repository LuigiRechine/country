'use client';

import { useActionState, useEffect } from 'react';
import { saveAddressAction } from '@/app/actions/account';
import Field from '@/components/auth/Field';
import type { FormState } from '@/lib/forms';

export interface AddressDto {
  id: string;
  label: string | null;
  recipient: string;
  cep: string;
  street: string;
  number: string;
  complement: string | null;
  district: string;
  city: string;
  state: string;
  isDefault: boolean;
}

interface Props {
  address?: AddressDto;
  defaultRecipient?: string;
  onSaved?: () => void;
  onCancel?: () => void;
}

export default function AddressForm({ address, defaultRecipient, onSaved, onCancel }: Props) {
  const [state, action, pending] = useActionState<FormState, FormData>(saveAddressAction, {});
  const err = state.fieldErrors ?? {};
  const v = (name: keyof AddressDto, fallback = '') => state.values?.[name] ?? (address?.[name] as string | null | undefined) ?? fallback;

  useEffect(() => { if (state.ok) onSaved?.(); }, [state.ok, onSaved]);

  return (
    <form action={action} className="auth-form address-form" noValidate>
      {address && <input type="hidden" name="id" value={address.id} />}
      {state.error && <p className="form-message form-message--error" role="alert">{state.error}</p>}

      <div className="form-two-cols">
        <Field id="label" label="Identificação (opcional)" error={err.label}>
          <input id="label" name="label" placeholder="Casa, trabalho..." defaultValue={v('label')} maxLength={40} />
        </Field>
        <Field id="recipient" label="Quem recebe" error={err.recipient}>
          <input id="recipient" name="recipient" autoComplete="name" required defaultValue={v('recipient', defaultRecipient)} />
        </Field>
      </div>
      <div className="form-two-cols">
        <Field id="cep" label="CEP" error={err.cep}>
          <input id="cep" name="cep" inputMode="numeric" autoComplete="postal-code" placeholder="00000-000" required defaultValue={v('cep')} maxLength={9} />
        </Field>
        <Field id="state" label="Estado (sigla)" error={err.state}>
          <input id="state" name="state" autoComplete="address-level1" placeholder="SP" required maxLength={2} defaultValue={v('state')} />
        </Field>
      </div>
      <Field id="street" label="Rua" error={err.street}>
        <input id="street" name="street" autoComplete="address-line1" required defaultValue={v('street')} />
      </Field>
      <div className="form-two-cols">
        <Field id="number" label="Número" error={err.number}>
          <input id="number" name="number" required defaultValue={v('number')} maxLength={20} />
        </Field>
        <Field id="complement" label="Complemento (opcional)" error={err.complement}>
          <input id="complement" name="complement" autoComplete="address-line2" defaultValue={v('complement')} maxLength={60} />
        </Field>
      </div>
      <div className="form-two-cols">
        <Field id="district" label="Bairro" error={err.district}>
          <input id="district" name="district" required defaultValue={v('district')} />
        </Field>
        <Field id="city" label="Cidade" error={err.city}>
          <input id="city" name="city" autoComplete="address-level2" required defaultValue={v('city')} />
        </Field>
      </div>
      <label className="checkbox-row">
        <input type="checkbox" name="isDefault" defaultChecked={address?.isDefault ?? false} /> Usar como endereço padrão
      </label>

      <div className="form-actions">
        <button type="submit" className="edit-btn" disabled={pending}>{pending ? 'Salvando...' : 'Salvar endereço'}</button>
        {onCancel && <button type="button" className="ghost-btn" onClick={onCancel}>Cancelar</button>}
      </div>
    </form>
  );
}
