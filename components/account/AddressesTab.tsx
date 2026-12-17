'use client';

import { useState, useTransition } from 'react';
import { deleteAddressAction, setDefaultAddressAction } from '@/app/actions/account';
import AddressForm, { type AddressDto } from '@/components/account/AddressForm';
import { formatCep } from '@/lib/format';

export default function AddressesTab({ addresses, userName }: { addresses: AddressDto[]; userName: string }) {
  const [editing, setEditing] = useState<string | 'new' | null>(null);
  const [pending, startTransition] = useTransition();

  return (
    <div className="account-tab-content">
      <h2>Endereços Cadastrados</h2>

      {addresses.length === 0 && editing !== 'new' && <p>Você ainda não cadastrou nenhum endereço.</p>}

      {addresses.map((a) =>
        editing === a.id ? (
          <AddressForm key={a.id} address={a} onSaved={() => setEditing(null)} onCancel={() => setEditing(null)} />
        ) : (
          <div key={a.id} className="address-card">
            <div>
              <strong>{a.label || a.recipient}{a.isDefault && <span className="badge-default">Padrão</span>}</strong>
              <p>{a.recipient}</p>
              <p>{a.street}, {a.number}{a.complement ? ` – ${a.complement}` : ''}</p>
              <p>{a.district}, {a.city}/{a.state} • CEP {formatCep(a.cep)}</p>
            </div>
            <div className="address-actions">
              <button type="button" className="ghost-btn" onClick={() => setEditing(a.id)}>Editar</button>
              {!a.isDefault && <button type="button" className="ghost-btn" disabled={pending} onClick={() => startTransition(() => setDefaultAddressAction(a.id))}>Tornar padrão</button>}
              <button type="button" className="ghost-btn ghost-btn--danger" disabled={pending} onClick={() => { if (window.confirm('Excluir este endereço?')) startTransition(() => deleteAddressAction(a.id)); }}>Excluir</button>
            </div>
          </div>
        ),
      )}

      {editing === 'new' ? (
        <AddressForm defaultRecipient={userName} onSaved={() => setEditing(null)} onCancel={() => setEditing(null)} />
      ) : (
        <button type="button" className="edit-btn" onClick={() => setEditing('new')}>Adicionar novo endereço</button>
      )}
    </div>
  );
}
