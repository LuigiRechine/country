// Dá (ou tira) o papel de administrador do painel a uma conta JÁ cadastrada no site.
// Uso: npm run admin:promote -- email@exemplo.com          (promove)
//      npm run admin:promote -- email@exemplo.com --remover (volta a cliente)
// Usa o banco de DATABASE_URL. Não cria contas nem mexe em senha: o lojista se cadastra
// pelo site e depois é promovido por aqui.
import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client";

async function main() {
  const [email, flag] = process.argv.slice(2);
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    console.error("Informe o e-mail da conta: npm run admin:promote -- email@exemplo.com [--remover]");
    process.exit(1);
  }
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL não está definida.");
  const database = new URL(url).pathname.slice(1);
  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });
  try {
    const role = flag === "--remover" ? "CUSTOMER" : "ADMIN";
    const user = await prisma.user.findUnique({ where: { email: email.toLowerCase() }, select: { id: true } });
    if (!user) {
      console.error(`Nenhuma conta com esse e-mail no banco "${database}". Cadastre-a pelo site primeiro.`);
      process.exit(1);
    }
    await prisma.user.update({ where: { id: user.id }, data: { role } });
    // Encerra as sessões abertas para o novo papel valer já no próximo acesso.
    await prisma.session.deleteMany({ where: { userId: user.id } });
    console.log(`Conta ${role === "ADMIN" ? "promovida a administrador" : "voltou a ser cliente"} no banco "${database}". Faça login de novo.`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
