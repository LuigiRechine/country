'use client';

import { useActionState, useEffect, useRef, useState } from 'react';
import { saveAddressAction } from '@/app/actions/account';
import Field from '@/components/auth/Field';
import { useCepLookup } from '@/lib/hooks/use-cep-lookup';
import { isValidCep, maskCep, normalizeCep } from '@/lib/shipping/cep';
import type { FormState } from '@/lib/forms';
import '@/styles/addressForm.css';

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
  /** Recebe o id do endereço salvo (novo ou existente). */
  onSaved?: (addressId?: string) => void;
  onCancel?: () => void;
}

type AutoField = 'street' | 'district' | 'city' | 'state';

export default function AddressForm({ address, defaultRecipient, onSaved, onCancel }: Props) {
  const [state, action, pending] = useActionState<FormState, FormData>(saveAddressAction, {});
  const err = state.fieldErrors ?? {};
  const v = (name: keyof AddressDto, fallback = '') => state.values?.[name] ?? (address?.[name] as string | null | undefined) ?? fallback;

  // Campos preenchidos pela consulta de CEP. O cliente pode corrigir qualquer um deles.
  const [fields, setFields] = useState<Record<AutoField, string>>({
    street: v('street'), district: v('district'), city: v('city'), state: v('state'),
  });
  const [cep, setCep] = useState(maskCep(v('cep')));
  const autoFilled = useRef<Set<AutoField>>(new Set());
  const lastLookup = useRef(address ? normalizeCep(address.cep) : '');
  const numberRef = useRef<HTMLInputElement>(null);
  const streetRef = useRef<HTMLInputElement>(null);
  const { state: cepState, lookup, reset } = useCepLookup();

  const savedHandler = useRef(onSaved);
  useEffect(() => { savedHandler.current = onSaved; }, [onSaved]);
  useEffect(() => { if (state.ok) savedHandler.current?.(state.data?.addressId); }, [state]);

  async function runLookup(digits: string) {
    if (!isValidCep(digits)) return;
    lastLookup.current = digits;
    const result = await lookup(digits);
    if (!result) return;
    setFields((current) => {
      const next = { ...current };
      const incoming: Record<AutoField, string> = { street: result.street, district: result.district, city: result.city, state: result.state };
      (Object.keys(incoming) as AutoField[]).forEach((key) => {
        // Só preenche campos vazios ou preenchidos antes pela consulta; nunca apaga o que o cliente digitou.
        if (incoming[key] && (!current[key] || autoFilled.current.has(key))) {
          next[key] = incoming[key];
          autoFilled.current.add(key);
        }
      });
      return next;
    });
    setTimeout(() => (result.street ? numberRef.current : streetRef.current)?.focus(), 0);
  }

  function onCepChange(value: string) {
    const masked = maskCep(value);
    setCep(masked);
    const digits = normalizeCep(masked);
    if (digits.length < 8) { reset(); lastLookup.current = ''; return; }
    if (digits !== lastLookup.current) void runLookup(digits); // consulta automática ao completar 8 dígitos
  }

  function onFieldChange(key: AutoField, value: string) {
    autoFilled.current.delete(key); // o cliente corrigiu: não sobrescrever mais
    setFields((current) => ({ ...current, [key]: key === 'state' ? value.toUpperCase().slice(0, 2) : value }));
  }

  const cepDigits = normalizeCep(cep);
  const cepMessage = cepState.status === 'idle' || cepState.status === 'loading' ? null : cepState.message;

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

      <Field id="cep" label="CEP" error={err.cep}>
        <div className="cep-row">
          <input
            id="cep" name="cep" inputMode="numeric" autoComplete="postal-code" placeholder="00000-000"
            required value={cep} maxLength={9} onChange={(e) => onCepChange(e.target.value)}
            aria-describedby="cep-status"
          />
          <button type="button" className="ghost-btn cep-btn" disabled={!isValidCep(cepDigits) || cepState.status === 'loading'} onClick={() => runLookup(cepDigits)}>
            {cepState.status === 'loading' ? 'Buscando…' : 'Buscar CEP'}
          </button>
        </div>
        <p id="cep-status" className={`cep-status cep-status--${cepState.status}`} role="status" aria-live="polite">
          {cepState.status === 'loading' ? 'Buscando endereço…' : cepMessage}
        </p>
      </Field>

      <Field id="street" label="Rua" error={err.street}>
        <input id="street" name="street" ref={streetRef} autoComplete="address-line1" required value={fields.street} onChange={(e) => onFieldChange('street', e.target.value)} />
      </Field>
      <div className="form-two-cols">
        <Field id="number" label="Número" error={err.number}>
          <input id="number" name="number" ref={numberRef} required defaultValue={v('number')} maxLength={20} />
        </Field>
        <Field id="complement" label="Complemento (opcional)" error={err.complement}>
          <input id="complement" name="complement" autoComplete="address-line2" defaultValue={v('complement')} maxLength={60} />
        </Field>
      </div>
      <div className="form-two-cols">
        <Field id="district" label="Bairro" error={err.district}>
          <input id="district" name="district" required value={fields.district} onChange={(e) => onFieldChange('district', e.target.value)} />
        </Field>
        <Field id="city" label="Cidade" error={err.city}>
          <input id="city" name="city" autoComplete="address-level2" required value={fields.city} onChange={(e) => onFieldChange('city', e.target.value)} />
        </Field>
      </div>
      <Field id="state" label="Estado (sigla)" error={err.state}>
        <input id="state" name="state" autoComplete="address-level1" placeholder="SP" required maxLength={2} value={fields.state} onChange={(e) => onFieldChange('state', e.target.value)} />
      </Field>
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
