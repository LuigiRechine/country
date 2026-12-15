'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Search } from 'lucide-react';

interface SearchFormProps {
  className: string;
  inputClassName: string;
  iconClassName: string;
  onSearch?: () => void;
}

export default function SearchForm({ className, inputClassName, iconClassName, onSearch }: SearchFormProps) {
  const router = useRouter();
  const [term, setTerm] = useState('');

  return (
    <form
      role="search"
      className={className}
      onSubmit={(e) => {
        e.preventDefault();
        const query = term.trim();
        router.push(query ? `/produtos?busca=${encodeURIComponent(query)}` : '/produtos');
        onSearch?.();
      }}
    >
      <input
        type="search"
        placeholder="Buscar produtos..."
        aria-label="Buscar produtos"
        value={term}
        onChange={(e) => setTerm(e.target.value)}
        className={inputClassName}
      />
      <button type="submit" aria-label="Buscar" className={iconClassName}>
        <Search size={20} />
      </button>
    </form>
  );
}
