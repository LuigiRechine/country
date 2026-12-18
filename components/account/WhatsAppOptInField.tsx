/** Autorização para avisos por WhatsApp. Só aparece quando o canal está ligado no servidor. */
export default function WhatsAppOptInField({ id, defaultChecked = false, error }: { id: string; defaultChecked?: boolean; error?: string }) {
  return (
    <div className="optin-field">
      <input type="hidden" name="whatsappChoice" value="1" />
      <label htmlFor={id}>
        <input id={id} name="whatsappOptIn" type="checkbox" defaultChecked={defaultChecked} aria-describedby={error ? `${id}-error` : undefined} />
        <span>Quero receber da Estação Country os avisos dos meus pedidos pelo WhatsApp neste telefone.</span>
      </label>
      {error && <p className="field-error" id={`${id}-error`} role="alert">{error}</p>}
    </div>
  );
}
