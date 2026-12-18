'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

const LINKS = [
  { href: '/painel', label: 'Resumo', exact: true },
  { href: '/painel/pedidos', label: 'Pedidos', exact: false },
];

export default function AdminNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="Painel" className="admin-nav">
      {LINKS.map(({ href, label, exact }) => {
        const active = exact ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);
        return (
          <Link key={href} href={href} className="admin-nav__link" aria-current={active ? 'page' : undefined}>
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
