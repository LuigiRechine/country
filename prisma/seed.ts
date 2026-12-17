import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client";
import { products } from "../data/products";
import { seedCatalog } from "../lib/services/catalog-seed";

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL não está definida.");
  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });
  try {
    const result = await seedCatalog(prisma, products);
    const variants = await prisma.productVariant.count();
    console.log(`Catálogo sincronizado: ${result.products} produtos, ${variants} variações.`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => { console.error(error); process.exit(1); });
