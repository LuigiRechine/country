import type { ReactNode } from 'react';
import '@/styles/ui-notice.css';

export type NoticeTone = 'info' | 'success' | 'warning' | 'danger';

/** Aviso em bloco. Erros são anunciados na hora (role="alert"); o resto, com educação (status). */
export function Notice({ tone = 'info', title, children }: { tone?: NoticeTone; title?: string; children: ReactNode }) {
  return (
    <div className={`ui-notice ui-notice--${tone}`} role={tone === 'danger' ? 'alert' : 'status'}>
      {title && <p className="ui-notice__title">{title}</p>}
      <div className="ui-notice__body">{children}</div>
    </div>
  );
}
