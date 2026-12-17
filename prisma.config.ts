import "dotenv/config";
import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  // Lido sem `env()` para que `prisma generate` funcione sem banco (CI/build).
  datasource: { url: process.env.DATABASE_URL ?? "" },
});
