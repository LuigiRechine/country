import '@/styles/ui-button.css';

export default function AdminLoading() {
  return (
    <div className="admin-loading" role="status" aria-live="polite">
      <span className="ui-button__spinner" aria-hidden="true" />
      <span>Carregando…</span>
    </div>
  );
}
