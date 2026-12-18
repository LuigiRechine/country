import { prisma } from '@/lib/db/client';

export const dynamic = 'force-dynamic';

/** GET /api/health — para monitores de disponibilidade. Não revela detalhes. */
export async function GET() {
  const headers = { 'Cache-Control': 'no-store' };
  try {
    await prisma.$queryRaw`SELECT 1`;
    return Response.json({ ok: true }, { headers });
  } catch {
    return Response.json({ ok: false }, { status: 503, headers });
  }
}
