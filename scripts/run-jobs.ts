// Roda a rotina automática uma vez, no banco de DATABASE_URL: npm run jobs:run
// CANCELA pedidos com prazo vencido e ENVIA avisos pendentes (se os canais estiverem configurados).
import 'dotenv/config';
import { prisma } from '@/lib/db/client';
import { runMaintenance } from '@/lib/services/maintenance-service';

runMaintenance()
  .then((result) => console.log(JSON.stringify(result, null, 2)))
  .catch((error) => { console.error(error instanceof Error ? error.name : 'erro'); process.exitCode = 1; })
  .finally(() => prisma.$disconnect());
