# Estação Country

Loja virtual de roupas, acessórios e produtos country (Next.js 16, React 19, TypeScript, Tailwind CSS 4).

Usa Node.js 24 na hospedagem e no CI (mínimo para desenvolver: 22.12).

Requer também um PostgreSQL (há um `docker-compose.yml`).

```bash
cp .env.example .env     # preencha as variáveis
docker compose up -d     # PostgreSQL local
npm ci                   # instala e gera o cliente do Prisma
npm run db:deploy        # aplica as migrações
npm run db:seed          # carrega o catálogo
npm run dev
```

```bash
npm run lint
npm run typecheck
npm test                 # unitários; os de banco rodam se TEST_DATABASE_URL estiver definida
npm run build
```

Publicação: [docs/publicacao.md](docs/publicacao.md). Avisos por e-mail e WhatsApp: [docs/avisos.md](docs/avisos.md).

Detalhes de banco, autenticação, pedidos, CEP, frete e integração com o ERP: [PROJECT_STATUS.md](PROJECT_STATUS.md).

## Onde alterar
- Contatos, endereço, horário e redes sociais: `config/store.ts`
- Regras comerciais: `config/commerce.ts`
- Produtos: `data/products.ts` (depois de alterar, rode `npm run db:seed`)

### Foto de um produto sem imagem
Coloque o arquivo em `public/produtos/` e informe o caminho em `imagens` no produto.
O placeholder some sozinho. O teste de imagens espera a quantidade de placeholders: atualize-a.

Regras oficiais e andamento: [PROJECT_STATUS.md](PROJECT_STATUS.md).
