# Estação Country

Loja virtual de roupas, acessórios e produtos country (Next.js 16, React 19, TypeScript, Tailwind CSS 4).

Requer Node.js 22.12 ou superior.

```bash
npm ci
npm run dev        # desenvolvimento
npm run lint
npm run typecheck
npm test           # regras de frete, pagamento, carrinho, catálogo e contato
npm run build
```

## Onde alterar
- Contatos: `config/store.ts`
- Regras comerciais: `config/commerce.ts`
- Produtos: `data/products.ts`

### Foto de um produto sem imagem
Coloque o arquivo em `public/produtos/` e informe o caminho em `imagens` no produto.
O placeholder some sozinho. O teste de imagens espera a quantidade de placeholders: atualize-a.

Regras oficiais e andamento: [PROJECT_STATUS.md](PROJECT_STATUS.md).
