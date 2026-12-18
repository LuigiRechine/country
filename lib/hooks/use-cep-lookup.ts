'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

export interface CepResult {
  cep: string;
  street: string;
  district: string;
  city: string;
  state: string;
  complete: boolean;
  missing: ('street' | 'district')[];
}

export type CepLookupState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'found'; message: string }
  | { status: 'partial'; message: string }
  | { status: 'error'; message: string };

const CLIENT_TIMEOUT_MS = 8000;
const MANUAL_HINT = 'Você pode preencher o endereço manualmente.';

/**
 * Consulta de CEP pelo servidor (/api/cep). Cancela consultas antigas, tem tempo limite próprio
 * e NUNCA bloqueia o formulário: qualquer falha apenas devolve uma mensagem.
 */
export function useCepLookup() {
  const [state, setState] = useState<CepLookupState>({ status: 'idle' });
  const controller = useRef<AbortController | null>(null);

  useEffect(() => () => controller.current?.abort(), []);

  const reset = useCallback(() => {
    controller.current?.abort();
    setState({ status: 'idle' });
  }, []);

  const lookup = useCallback(async (digits: string): Promise<CepResult | null> => {
    controller.current?.abort();
    const current = new AbortController();
    controller.current = current;
    const timer = setTimeout(() => current.abort('timeout'), CLIENT_TIMEOUT_MS);
    setState({ status: 'loading' });

    try {
      const response = await fetch(`/api/cep/${digits}`, { signal: current.signal });
      const body = (await response.json().catch(() => null)) as
        | { ok: true; data: CepResult }
        | { ok: false; error: { code: string; message: string } }
        | null;
      if (current.signal.aborted) return null;

      if (body?.ok) {
        const data = body.data;
        setState(
          data.complete
            ? { status: 'found', message: 'Endereço encontrado. Confira os dados e informe o número.' }
            : { status: 'partial', message: `Encontramos ${data.city}/${data.state}, mas faltam dados da rua ou do bairro. Preencha-os manualmente.` },
        );
        return data;
      }
      const message = body && !body.ok ? body.error.message : 'Não foi possível consultar o CEP agora.';
      const hint = body && !body.ok && body.error.code === 'INVALID_CEP' ? '' : ` ${MANUAL_HINT}`;
      setState({ status: 'error', message: message.includes('manualmente') ? message : `${message}${hint}` });
      return null;
    } catch {
      if (current.signal.aborted && current.signal.reason !== 'timeout') return null; // substituída por outra consulta
      setState({ status: 'error', message: `A consulta de CEP demorou ou falhou. ${MANUAL_HINT}` });
      return null;
    } finally {
      clearTimeout(timer);
    }
  }, []);

  return { state, lookup, reset };
}
