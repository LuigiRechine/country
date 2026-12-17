// Aviso para áreas de conta ainda não disponíveis (login real chega na Etapa 4).
export default function PreviewNotice({ children }: { children: React.ReactNode }) {
  return (
    <p role="note" className="preview-notice">{children}</p>
  );
}
