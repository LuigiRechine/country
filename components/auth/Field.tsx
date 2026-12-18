import '@/styles/auth.css';
import '@/styles/addressForm.css';

interface FieldProps {
  id: string;
  label: string;
  error?: string;
  children: React.ReactNode;
}

/** Campo de formulário no padrão visual existente (.input-group). */
export default function Field({ id, label, error, children }: FieldProps) {
  return (
    <div className="input-group">
      <label htmlFor={id}>{label}</label>
      {children}
      {error && <p className="field-error" id={`${id}-error`} role="alert">{error}</p>}
    </div>
  );
}
