// Publicação na Vercel (ver vercel.json). Em produção, atualiza o banco antes de montar o site:
// se a atualização falhar, a versão nova não entra no ar e a anterior continua.
// Prévias (outros ramos) nunca mexem no banco. As migrações precisam funcionar também com a versão
// anterior do site, que continua no ar durante a publicação.
import { spawnSync } from 'node:child_process';

function run(command, env = {}) {
  console.log(`\n> ${command}`);
  const { status } = spawnSync(command, { stdio: 'inherit', shell: true, env: { ...process.env, ...env } });
  if (status !== 0) process.exit(status ?? 1);
}

const pooled = process.env.DATABASE_URL;
if (process.env.VERCEL_ENV !== 'production') {
  console.log('[banco] publicação de prévia: o banco não é alterado.');
} else if (!pooled) {
  console.warn('[banco] DATABASE_URL não existe: o site vai ao ar só como vitrine, sem cadastro nem pedidos.');
} else {
  // Migrações exigem a conexão direta; a outra passa por um intermediário de conexões.
  const env = { DATABASE_URL: process.env.DATABASE_URL_UNPOOLED || pooled };
  run('npx prisma migrate deploy', env);
  run('npx tsx prisma/seed.ts', env);
}
run('npx next build');
