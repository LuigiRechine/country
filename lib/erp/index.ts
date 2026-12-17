import { env } from '@/lib/env';
import type { ErpAdapter } from '@/lib/erp/adapter';
import { NotConnectedErpAdapter } from '@/lib/erp/adapters/not-connected';

let override: ErpAdapter | null = null;
let cached: ErpAdapter | null = null;

/**
 * Adaptador ativo, escolhido por ERP_ADAPTER. Para conectar o ERP real: criar a classe em
 * lib/erp/adapters/, implementar `ErpAdapter` e registrá-la aqui. Nada mais muda.
 */
export function getErpAdapter(): ErpAdapter {
  if (override) return override;
  cached ??= (() => {
    switch (env().ERP_ADAPTER) {
      case 'not-connected':
      default:
        return new NotConnectedErpAdapter();
    }
  })();
  return cached;
}

/** Apenas para testes: troca o adaptador (use null para restaurar). */
export function setErpAdapterForTests(adapter: ErpAdapter | null) { override = adapter; }
