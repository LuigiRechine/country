import type { PrismaClient } from '@/generated/prisma/client';
import type { Product } from '@/types/product';

const GENDER = { Masculino: 'MASCULINO', Feminino: 'FEMININO', Unissex: 'UNISSEX' } as const;
const TAG = { Novo: 'NOVO', Oferta: 'OFERTA', 'Mais Vendido': 'MAIS_VENDIDO' } as const;

export const slugify = (text: string) =>
  text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

export const variantSku = (productId: number, color: string, size: string) =>
  `EC${String(productId).padStart(6, '0')}-${color.replace('#', '').toUpperCase()}-${size}`;

/**
 * Espelha o catálogo de data/products.ts no banco (mesmos ids). É idempotente e NÃO toca nos
 * campos que pertencem ao ERP (erpProductId, erpVariantId, erpQuantity, availability...).
 */
export async function seedCatalog(prisma: PrismaClient, catalog: Product[]) {
  for (const p of catalog) {
    const brand = await prisma.brand.upsert({ where: { name: p.marca }, create: { name: p.marca, slug: slugify(p.marca) }, update: {} });
    const category = await prisma.category.upsert({ where: { name: p.categoria }, create: { name: p.categoria, slug: slugify(p.categoria) }, update: {} });
    const data = {
      slug: slugify(p.nome),
      name: p.nome,
      description: p.descricao,
      brandId: brand.id,
      categoryId: category.id,
      gender: GENDER[p.genero],
      priceCents: Math.round(p.preco * 100),
      oldPriceCents: p.precoAntigo ? Math.round(p.precoAntigo * 100) : null,
      rating: p.avaliacao,
      tag: p.destaque ? TAG[p.destaque] : null,
      active: true,
    };
    await prisma.product.upsert({ where: { id: p.id }, create: { id: p.id, ...data }, update: data });

    // Imagens: sem fotos, nenhuma linha (a interface usa o placeholder).
    await prisma.productImage.deleteMany({ where: { productId: p.id } });
    if (p.imagens.length) {
      await prisma.productImage.createMany({ data: p.imagens.map((url, position) => ({ productId: p.id, url, position, alt: p.nome })) });
    }

    const keep: { color: string; size: string }[] = [];
    for (const color of p.cores) {
      for (const size of p.tamanhos) {
        keep.push({ color, size });
        await prisma.productVariant.upsert({
          where: { productId_color_size: { productId: p.id, color, size } },
          create: { productId: p.id, color, size, sku: variantSku(p.id, color, size) },
          update: { active: true },
        });
      }
    }
    // Variações que saíram do catálogo ficam inativas (pedidos antigos continuam apontando para elas).
    await prisma.productVariant.updateMany({
      where: { productId: p.id, NOT: { OR: keep.map((k) => ({ color: k.color, size: k.size })) } },
      data: { active: false },
    });
  }
  // Mantém a sequência de ids à frente dos ids explícitos.
  await prisma.$executeRawUnsafe(`SELECT setval(pg_get_serial_sequence('"Product"', 'id'), GREATEST((SELECT MAX(id) FROM "Product"), 1))`);
  return { products: catalog.length };
}
