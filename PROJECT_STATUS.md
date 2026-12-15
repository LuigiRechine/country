# PROJECT_STATUS — Estação Country

Atualizado em 14/12/2026. **Etapa 1 (Estabilização) concluída.** A Etapa 2 aguarda autorização.

## Regras comerciais oficiais

Substituem qualquer informação conflitante do código antigo ou da auditoria.

| Assunto | Regra | Onde configurar |
| --- | --- | --- |
| WhatsApp | (15) 98133-5846 (`5515981335846`) | `config/store.ts` |
| Frete grátis | a partir de R$ 399,00 | `config/commerce.ts` |
| Valor do frete pago | **não definido** (`null` → "A calcular") | `paidShippingFeeCents` |
| PIX | 5% de desconto | `pixDiscountPercent` |
| Cartão de crédito | até 10x; **não anunciar "sem juros"** | `maxCardInstallments` |
| Boleto | não aceito | `paymentMethods` |
| Personalização pelo cliente | não existe (sem editor, upload, iniciais ou nomes) | — |
| Prazo de produção | fixo, **dias não informados** (`null` → nada é exibido) | `productionTimeDays` |
| Produtos sem foto | placeholder neutro; não inventar nem reaproveitar fotos | `lib/product-image.ts` |

Não inventar informações comerciais que não foram fornecidas.

### Premissas adotadas (confirmar)
- O frete grátis considera o subtotal dos produtos **antes** do desconto PIX.
- O desconto PIX incide só sobre os produtos, não sobre o frete.
- Limite técnico de 99 unidades por linha do carrinho.

## Como fica o pedido por enquanto
Sem pagamento integrado, o checkout valida o endereço e abre o WhatsApp da loja com o resumo.
Nada é marcado como confirmado, o carrinho é mantido e `/checkout/sucesso` redireciona para `/carrinho`.
O visual de sucesso está em `components/checkout/OrderConfirmation.tsx` para a Etapa 6.

## Feito na Etapa 1
- Next.js e eslint-config-next 16.2.9 → 16.4.6; dependências transitivas corrigidas.
- ESLint: 14 erros e 5 avisos → 0.
- COMPRAR adiciona ao carrinho; preço, nome e imagem do carrinho vêm sempre do catálogo.
- Frete, PIX e parcelas centralizados; carrinho e checkout usam o mesmo cálculo.
- Busca, filtros da URL, "Mais Vendidos", paginação, marcas, tamanhos e cores.
- 404 real para produto inexistente.
- Estouro horizontal corrigido; menu recolhido abaixo de 1024 px.
- Contatos centralizados; link quebrado do rodapé e número antigo removidos.
- Páginas de envios, pagamentos, garantia, cancelamentos e favoritos deixaram de exibir conteúdo errado.
- 6 produtos com placeholder; `lang="pt-BR"` e títulos de página.

### Removidos, com justificativa
- `data/featuredProducts.ts`: sem uso, com dados e caminhos de imagem divergentes.
- `styles/MenProducts.css` e `styles/WomenProducts.css`: não importados e apontavam para imagens inexistentes.
- Links `countrystyle.troque.app.br` e WhatsApp 99758-6603 na página de trocas.
- "PIX • Confirmado", "5 a 8 dias úteis" e a promessa de e-mail da tela de sucesso.
- Campo `parcelas` de cada produto (agora vem da configuração).

## Pendências de informação (loja)
1. Valor ou tabela do frete pago.
2. Dias do prazo de produção.
3. Perfis oficiais de Instagram e Facebook (rodapé e contato divergem).
4. A central de trocas `countrystyle.troque.app.br` é da loja?
5. Confirmar os textos de trocas e devoluções (prazo de 7 dias, primeira troca com reenvio grátis).
6. A privacidade cita cartão de débito: a loja aceita?
7. Textos de garantia e cancelamentos; fotos dos produtos 6, 9, 11, 13, 15 e 16.
8. Aprovar o pedido via WhatsApp como solução provisória.

## Ainda simulado ou ausente
- Login, cadastro, recuperação de senha e "Minha conta" (dados fictícios): Etapa 4.
- Botão de favoritar nos cards não salva nada.
- Avaliações dos produtos são valores fixos no cadastro, não de clientes.
- Cards da listagem adicionam com cor e tamanho pré-selecionados (o primeiro de cada).
- Sem banco, autenticação, Mercado Pago, cálculo por CEP, painel ou e-mails.
- Acessibilidade completa, modo escuro e cabeçalhos de segurança: Etapa 8.
- `npm audit`: 0 vulnerabilidades em produção; 1 de severidade baixa em ferramenta de lint.

## Plano
1. Estabilização — **concluída**
2. Conteúdo e consistência
3. Banco e catálogo (Prisma + PostgreSQL)
4. Contas (autenticação)
5. Checkout e frete
6. Mercado Pago (respeitando PIX 5%, 10x e sem boleto)
7. Administração
8. Lançamento
