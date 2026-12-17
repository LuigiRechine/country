import './env';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { hasTestDb } from './env';
import { prisma } from '@/lib/db/client';
import { products } from '@/data/products';
import { seedCatalog, variantSku } from '@/lib/services/catalog-seed';
import { resetEverythingAndSeed } from './helpers';

describe.skipIf(!hasTestDb)('banco de dados e catálogo', () => {
  beforeAll(resetEverythingAndSeed);
  afterAll(() => prisma.$disconnect());

  it('conecta ao PostgreSQL', async () => {
    const [row] = await prisma.$queryRaw<{ ok: number }[]>`SELECT 1 AS ok`;
    expect(row.ok).toBe(1);
  });

  it('o catálogo do banco espelha data/products.ts com os mesmos ids', async () => {
    const rows = await prisma.product.findMany({ include: { brand: true, category: true, images: true, variants: true }, orderBy: { id: 'asc' } });
    expect(rows.map((r) => r.id)).toEqual(products.map((p) => p.id));
    for (const p of products) {
      const row = rows.find((r) => r.id === p.id)!;
      expect(row.name).toBe(p.nome);
      expect(row.priceCents).toBe(Math.round(p.preco * 100));
      expect(row.oldPriceCents).toBe(p.precoAntigo ? Math.round(p.precoAntigo * 100) : null);
      expect(row.brand.name).toBe(p.marca);
      expect(row.category.name).toBe(p.categoria);
      expect(row.images.map((i) => i.url)).toEqual(p.imagens);
      expect(row.variants).toHaveLength(p.cores.length * p.tamanhos.length);
    }
  });

  it('gera SKUs únicos e estáveis por variação', async () => {
    const variants = await prisma.productVariant.findMany();
    expect(new Set(variants.map((v) => v.sku)).size).toBe(variants.length);
    expect(variantSku(1, '#3B1F0A', '38')).toBe('EC000001-3B1F0A-38');
  });

  it('produtos sem foto não ganham imagem inventada', async () => {
    const without = products.filter((p) => p.imagens.length === 0).map((p) => p.id);
    expect(without).toHaveLength(6);
    expect(await prisma.productImage.count({ where: { productId: { in: without } } })).toBe(0);
  });

  it('o seed é idempotente e preserva campos que pertencem ao ERP', async () => {
    const variant = await prisma.productVariant.findFirstOrThrow({ where: { productId: 1 } });
    await prisma.productVariant.update({ where: { id: variant.id }, data: { erpQuantity: 7, availability: 'IN_STOCK', erpVariantId: 'ERP-V-1' } });
    await prisma.product.update({ where: { id: 1 }, data: { erpProductId: 'ERP-P-1' } });
    const before = await prisma.productVariant.count();

    await seedCatalog(prisma, products);

    expect(await prisma.productVariant.count()).toBe(before);
    const after = await prisma.productVariant.findUniqueOrThrow({ where: { id: variant.id } });
    expect(after).toMatchObject({ erpQuantity: 7, availability: 'IN_STOCK', erpVariantId: 'ERP-V-1' });
    expect((await prisma.product.findUniqueOrThrow({ where: { id: 1 } })).erpProductId).toBe('ERP-P-1');
  });

  it('a sequência de ids continua após os ids explícitos', async () => {
    const created = await prisma.product.create({
      data: { slug: 'novo-produto-teste', name: 'Novo', description: 'x', brandId: 1, categoryId: 1, gender: 'UNISSEX', priceCents: 1000 },
    });
    expect(created.id).toBeGreaterThan(products.length);
  });
});
