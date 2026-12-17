// IMPORTAR PRIMEIRO em todo teste de integração: aponta o app para o banco de TESTE.
const url = process.env.TEST_DATABASE_URL;

export const hasTestDb = Boolean(url);

// Sem banco de teste os testes de integração são pulados; este valor só evita erro ao importar o cliente.
if (!url && !process.env.DATABASE_URL) process.env.DATABASE_URL = 'postgresql://sem-banco:sem-banco@127.0.0.1:1/pulado';

if (url) {
  if (!/test/i.test(new URL(url).pathname)) {
    throw new Error('TEST_DATABASE_URL precisa apontar para um banco cujo nome contenha "test": o conteúdo é APAGADO nos testes.');
  }
  process.env.DATABASE_URL = url;
  process.env.INTERNAL_API_TOKEN = 'internal-token-for-tests-0123456789abcdef';
  process.env.ERP_INBOUND_TOKEN = 'inbound-token-for-tests-0123456789abcdef!';
  process.env.ERP_ADAPTER = 'not-connected';
}

export const INTERNAL_TOKEN = 'internal-token-for-tests-0123456789abcdef';
export const INBOUND_TOKEN = 'inbound-token-for-tests-0123456789abcdef!';
