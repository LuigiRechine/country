import { prisma } from '@/lib/db/client';
import { products } from '@/data/products';
import { seedCatalog } from '@/lib/services/catalog-seed';
import { hashPassword } from '@/lib/auth/password';
import { createOrder } from '@/lib/services/order-service';
import { applyPaymentUpdate } from '@/lib/services/payment-service';

/** Apaga TUDO (inclusive catálogo) e recria o catálogo a partir de data/products.ts. */
export async function resetEverythingAndSeed() {
  const tables = await prisma.$queryRaw<{ tablename: string }[]>`SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename NOT LIKE '\_prisma%'`;
  await prisma.$executeRawUnsafe(`TRUNCATE ${tables.map((t) => `"${t.tablename}"`).join(', ')} RESTART IDENTITY CASCADE`);
  await seedCatalog(prisma, products);
}

/** Limpa dados de clientes e pedidos, preservando o catálogo (e zerando os campos do ERP). */
export async function resetTransactional() {
  await prisma.$executeRawUnsafe(
    `TRUNCATE "User","Notification","PasswordResetToken","Session","AuthThrottle","Address","Order","OrderItem","Payment","PaymentWebhookEvent","OrderEvent","StockMovement","ErpOperationLog","ErpInboundEvent" RESTART IDENTITY CASCADE`,
  );
  await prisma.productVariant.updateMany({ data: { availability: 'UNKNOWN', erpQuantity: null, erpVariantId: null, erpSyncedAt: null } });
  await prisma.product.updateMany({ data: { erpProductId: null, active: true } });
}

let cachedHash: Promise<string> | null = null;
export const TEST_PASSWORD = 'senha-segura-123';

/** Cria usuário direto no banco (reaproveita um hash para ser rápido). */
export async function createTestUser(email = 'cliente@example.com', name = 'Cliente Teste') {
  cachedHash ??= hashPassword(TEST_PASSWORD);
  return prisma.user.create({ data: { name, email, phone: '15999998888', passwordHash: await cachedHash } });
}

export const ADDRESS = {
  label: 'Casa', recipient: 'Cliente Teste', cep: '18200170', street: 'Rua Barbosa Franco', number: '97',
  complement: null, district: 'Centro', city: 'Itapetininga', state: 'SP', isDefault: false,
};

export const createTestAddress = (userId: string, overrides: Partial<typeof ADDRESS> = {}) =>
  prisma.address.create({ data: { userId, ...ADDRESS, ...overrides } });

/** Cor e tamanho válidos do produto no catálogo atual. */
export function variantOf(productId: number, index = 0) {
  const p = products.find((x) => x.id === productId)!;
  return { productId, color: p.cores[0], size: p.tamanhos[index], priceCents: Math.round(p.preco * 100) };
}

export async function placeOrder(userId: string, addressId: string, opts: { productId?: number; quantity?: number; method?: 'PIX' | 'CREDIT_CARD'; key?: string } = {}) {
  const v = variantOf(opts.productId ?? 1);
  return createOrder(userId, {
    items: [{ productId: v.productId, color: v.color, size: v.size, quantity: opts.quantity ?? 1 }],
    addressId,
    paymentMethod: opts.method ?? 'PIX',
    idempotencyKey: opts.key ?? `key-${Math.random().toString(36).slice(2)}-${Date.now()}`,
  });
}

export async function approvePayment(orderCode: string) {
  return applyPaymentUpdate({
    provider: 'MERCADO_PAGO', eventId: `evt-${orderCode}-${Math.random().toString(36).slice(2)}`, eventType: 'payment.updated',
    orderCode, status: 'APPROVED', gatewayTransactionId: `tx-${orderCode}`,
  });
}
