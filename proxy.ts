import { NextResponse, type NextRequest } from 'next/server';
import { PRIVATE_PREFIXES, SESSION_COOKIE } from '@/lib/auth/constants';

// Verificação OTIMISTA: só confere se existe um cookie de sessão para poupar uma ida ao
// banco em páginas privadas. A validação real é feita em lib/auth/dal.ts.
export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const isPrivate = PRIVATE_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`));
  if (isPrivate && !request.cookies.has(SESSION_COOKIE)) {
    const url = new URL('/login', request.url);
    url.searchParams.set('next', pathname + search);
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ['/minha-conta/:path*', '/pedidos/:path*', '/checkout/:path*', '/painel/:path*'],
};
