'use client';

import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';

export default function AdminError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <div className="admin-error">
      <Notice tone="danger" title="Não foi possível carregar esta página">
        <p>Pode ser uma falha momentânea de conexão com o banco de dados. Tente de novo; se continuar, avise o suporte técnico.</p>
      </Notice>
      <Button onClick={() => retry()}>Tentar de novo</Button>
    </div>
  );
}
