export interface FormState {
  ok?: boolean;
  error?: string;
  fieldErrors?: Record<string, string>;
  /** Valores devolvidos ao formulário após erro (nunca inclui senhas). */
  values?: Record<string, string>;
  message?: string;
  /** Dados devolvidos ao concluir (ex.: id do endereço salvo). */
  data?: Record<string, string>;
}

/** Lê um FormData como objeto de textos (ignora arquivos). */
export function formToObject(formData: FormData): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of formData.entries()) if (typeof value === 'string') out[key] = value;
  return out;
}

export const withoutSecrets = (values: Record<string, string>) =>
  Object.fromEntries(Object.entries(values).filter(([k]) => !/password|senha/i.test(k)));
