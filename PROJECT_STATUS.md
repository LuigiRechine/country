# PROJECT_STATUS — Estação Country

Atualizado em 18/12/2026. **Etapas 1 a 4 concluídas (a Parte 4 é o checkout com CEP e a estrutura de frete).** A Parte 5 aguarda autorização.

> **Continuam PENDENTES, e não estão implementados:** a integração real com o ERP (existe só a camada genérica e um adaptador provisório que NÃO está conectado a nenhum ERP), o pagamento online (Mercado Pago) e um provedor real de frete (existe só a estrutura e um provedor provisório **sem tarifa**: o frete abaixo de R$ 399 fica "a calcular").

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
O cliente cria a conta (ou entra), escolhe um endereço salvo e a forma de pagamento (PIX ou cartão) e clica em **Registrar pedido**.
O pedido é gravado no banco como *Aguardando pagamento* (pagamento *Pendente*, ERP *Não enviado*) e a tela do pedido leva ao WhatsApp da loja, com o código do pedido, para combinar o pagamento.
Se o frete ainda não tem valor (pedido abaixo de R$ 399), o pedido é gravado como *frete a calcular*, com total parcial sem frete, e a tela e a mensagem do WhatsApp dizem que **a loja confirmará o valor final**. Nada é marcado como pago ou enviado ao ERP automaticamente. Quando o Mercado Pago for integrado, ele atualiza o pagamento pelo serviço `applyPaymentUpdate`.
`/checkout/sucesso` continua redirecionando para `/carrinho`; o visual de confirmação está em `components/checkout/OrderConfirmation.tsx` para quando houver pagamento confirmado.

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

## Etapa 2 — Conteúdo e consistência (concluída)

### Informações corrigidas
| Assunto | Antes | Agora |
| --- | --- | --- |
| Redes sociais | Rodapé e contato apontavam para perfis diferentes | Ocultas até a confirmação (`STORE.social` = `null`); WhatsApp segue no rodapé |
| Trocas | Prazo de 7 dias, primeira troca com reenvio grátis, exigência de etiquetas e embalagem | Neutro: condições "em definição", contato pelo WhatsApp; texto antigo guardado em `docs/pendencias/` |
| Devolução | Condições próprias da loja | Somente o direito de arrependimento do CDC (art. 49), com link para a lei |
| Defeito | "Sem custos adicionais" e substituição prometida | Remete aos direitos do CDC |
| Central de trocas | Link `countrystyle.troque.app.br` (já removido na Etapa 1) | Continua fora; trocas só pelo WhatsApp |
| Privacidade | Citava cartão de débito; senha "criptografada" duas vezes; sem menção ao WhatsApp nem ao carrinho local; data de junho | Débito e promessa de senha removidos; texto duplicado eliminado; WhatsApp e armazenamento local descritos; atualizada em dezembro de 2026; dados da empresa vêm da configuração |
| Rodapé | Selos Visa, Mastercard, PIX e Mercado Pago | Somente PIX e CARTÃO (de `COMMERCE.paymentMethods`) |
| Carrinho | "Pagamento 100% seguro" | "Pedido confirmado com a loja pelo WhatsApp" |
| Banner da home | "Enviamos com rapidez e segurança" | "Frete grátis a partir de R$ 399" |
| Garantia | Texto provisório | Cita o CDC e informa que o texto da loja está em preparação |
| Cancelamentos | Texto provisório | Orienta pelo WhatsApp e remete a Trocas e Devoluções |
| Envios / Pagamentos | Texto básico | Mesmas regras oficiais; orientam a consultar frete, prazo e parcelamento com a equipe |
| Endereço, horário, telefone, e-mail, CNPJ | Repetidos em vários arquivos | Uma única fonte: `config/store.ts` |
| Login, cadastro, senha, conta | "Login/Cadastro realizado com sucesso (Mock)", "Enviamos um link de recuperação" e dados de cliente fictício | Aviso de área demonstrativa; mensagens falsas removidas |

### Arquivos modificados
- Configuração: `config/store.ts`
- Páginas: `app/envios`, `app/pagamentos`, `app/garantia`, `app/cancelamentos`, `app/login`, `app/cadastro`, `app/esqueci-senha`, `app/minha-conta` (todas em `page.tsx`)
- Componentes: `ReturnsSection`, `PrivacySection`, `ContactSection`, `Footer`, `CartSummary`, `PromoBanner`, `ProductInfo`; novo `components/info/PreviewNotice.tsx`
- Estilos: `styles/infoPage.css`, `styles/returnsSection.css` (acréscimos; nenhuma cor, fonte ou layout alterado)
- Testes: novo `tests/consistency.test.ts`
- Documentação: `docs/pendencias/politica-de-trocas-original.md` (texto antigo preservado, não publicado)

### Links revisados
- 31 links internos únicos: todos respondem sem erro.
- WhatsApp: todos usam `wa.me/5515981335846`.
- `tel:` e `mailto:` únicos e iguais em todas as páginas.
- Externos mantidos: Código de Defesa do Consumidor (planalto.gov.br), consulta de CEP dos Correios, Google Maps (endereço da loja).
- Removidos: Instagram e Facebook (divergentes) e central de trocas.
- Os links externos tiveram o endereço conferido, mas não foram abertos, porque o ambiente de teste não acessa a internet.

### Testes realizados
- `npm run lint`: sem erros. `npx tsc --noEmit`: sem erros.
- `npm run build`: passou (20 rotas), com as fontes do Google neutralizadas numa cópia, porque o ambiente de teste as bloqueia.
- `npm test`: 23 testes passando (regras comerciais e consistência).
- Navegador: 16 páginas com resposta 200, sem erros de JavaScript e sem `alert()`. Nenhum termo proibido (boleto, débito, "sem juros", bandeiras, números antigos) apareceu em nenhuma delas.
- Layout: 18 páginas em 320, 360, 768, 1024, 1280 e 1440 px, sem rolagem horizontal, sem imagem quebrada e com rodapé e cabeçalho contidos.

## Etapa 3 — Banco de dados, contas e camada de ERP (concluída)

### O que foi implementado
- **Banco:** Prisma 7.10.1 + PostgreSQL, com migração inicial, seed do catálogo e testes contra um banco real.
- **Contas:** cadastro, login, logout, edição de dados, troca de senha, endereços (criar, editar, excluir, padrão) e histórico de pedidos, tudo gravado no banco. As telas simuladas deixaram de existir.
- **Pedidos:** o servidor recalcula preços, desconto PIX e frete (o navegador só informa produto, cor, tamanho e quantidade) e grava o pedido com cópia dos preços e do endereço.
- **Pagamentos:** estrutura pronta para PIX e cartão (sem boleto) e para notificações de gateway, com processamento idempotente. Sem gateway conectado.
- **Estoque:** estrutura de variações, retrato do ERP e histórico de movimentações. O estoque local **não** é fonte oficial.
- **ERP:** contratos, interface de adaptador, adaptador provisório *não conectado*, serviços, log de operações e rotas internas.

### Decisões de arquitetura (para você aprovar)
1. **Autenticação própria, sem biblioteca externa.** Senhas com scrypt (N=2^17, recomendação OWASP, parâmetros gravados no hash), sessões opacas no banco (só o hash do token é gravado), cookie `httpOnly` + `SameSite=Lax` (+ `Secure` e prefixo `__Host-` em produção), limite de tentativas de login e cadastro, mensagem de erro única no login, verificação de permissão na camada de dados (o `proxy.ts` só faz checagem otimista). Escolhi isso para ter poucas dependências e comportamento auditável; migrar para Better Auth no futuro é possível, pois os dados ficam em tabelas simples.
2. **Catálogo: o banco espelha `data/products.ts`** (mesmos ids, preços em centavos) por `npm run db:seed`, que é idempotente e não toca em campos do ERP. A vitrine **ainda lê o arquivo**; os pedidos usam sempre o preço do banco. Ler a vitrine do banco fica para quando houver painel administrativo (a mudança exigiria banco no build das páginas).
3. **CPF não foi criado.** Não é necessário agora. Se o ERP ou o Mercado Pago exigirem, é uma coluna nova, sem refazer nada.
4. **Recuperação de senha por e-mail NÃO foi implementada**: não há serviço de e-mail. A página `/esqueci-senha` diz isso com clareza e encaminha para o WhatsApp, em vez de fingir que enviou.
5. **A migração SQL foi gerada sem o motor de migração do Prisma**, porque o download dos binários dele estava bloqueado no meu ambiente. Gerei o SQL mecanicamente a partir do `schema.prisma`, seguindo as convenções do Prisma, e o apliquei num PostgreSQL 16 real, onde os 112 testes rodaram. **Na sua máquina, confira uma vez** (veja "Como configurar o banco"); se o Prisma indicar diferença, ele mesmo cria a migração corretiva.
6. **Frete pendente:** pedidos abaixo de R$ 399 são gravados com `shippingStatus = PENDING_QUOTE`, frete nulo e total *sem frete*, porque o valor do frete pago ainda não foi definido.

### Modelagem (`prisma/schema.prisma`)
Valores em centavos. Três status independentes no pedido: `status` (pedido), `paymentStatus` (pagamento) e `erpStatus` (integração).

| Grupo | Tabelas | Observações |
| --- | --- | --- |
| Usuários | `User`, `Session`, `AuthThrottle`, `Address` | e-mail único em minúsculas; senha só em hash; limite de tentativas guarda apenas hashes |
| Catálogo | `Brand`, `Category`, `Product`, `ProductImage`, `ProductVariant` | `Product.id` igual ao do catálogo atual; `erpProductId`, `erpVariantId`, `sku` únicos para relacionar com o ERP; variação = produto + cor + tamanho |
| Estoque | `StockMovement` | `SITE_*` são só informativos; `ERP_*` atualizam o retrato local; `appliedToSnapshot` diz se alterou algo |
| Pedidos | `Order`, `OrderItem`, `OrderEvent` | código público aleatório (EC-XXXXXXXX); `idempotencyKey` único por cliente; cópia de preços, cliente e endereço; linha do tempo |
| Pagamentos | `Payment`, `PaymentWebhookEvent` | PIX e cartão; `gatewayTransactionId` único por provedor; `eventId` único para webhooks |
| ERP | `ErpOperationLog`, `ErpInboundEvent` | toda operação e todo evento recebido ficam registrados |

Total: 17 tabelas, 15 enums, 37 índices e 16 chaves estrangeiras.

### Migrações
- `prisma/migrations/20261215000000_init`: cria todo o esquema. Lembrete do item 5 acima.

### Rotas internas (`/api/integrations/erp/*`)
Autenticação: `Authorization: Bearer <INTERNAL_API_TOKEN>` (nunca pela URL). Sem o token configurado, respondem 503. Formato único: `{ ok, data | error, meta: { requestId, adapter } }`. Todas respondem `Cache-Control: no-store`.

| Rota | Função |
| --- | --- |
| `GET /status` | adaptador ativo e quais tokens estão configurados |
| `GET /products` | consulta produtos no ERP (`search`, `page`, `pageSize`, `updatedSince`) |
| `GET /stock?sku=…` e `POST /stock` | consulta disponibilidade no ERP |
| `GET /orders` | lista pedidos do site com os três status (filtros `erpStatus`, `paymentStatus`) |
| `POST /orders` | envia um pedido ao ERP; só com pagamento aprovado; seguro repetir |
| `GET /orders/[id]` | situação local e, se o pedido já está no ERP, a consulta remota (`id` ou código) |
| `PATCH /orders/[id]` | atualiza informações no ERP (status de pagamento, endereço, observação) |
| `POST /cancellations` | cancela no site e avisa o ERP quando o pedido já está lá |
| `POST /updates` | recebe atualizações do ERP (`Authorization: Bearer <ERP_INBOUND_TOKEN>`) |

Com o adaptador atual, as rotas que dependem do ERP respondem **503 `ERP_NOT_CONNECTED`**, nunca sucesso.

### Contratos de integração
- `lib/erp/contracts.ts`: formato canônico do site (Zod) para pedido, produtos, estoque, atualização, cancelamento e eventos recebidos (`order.accepted`, `order.status_changed`, `order.cancelled`, `stock.updated`). **Não são a API do ERP**: nenhuma URL ou campo do ERP foi assumido.
- `lib/erp/adapter.ts`: interface `ErpAdapter` (`listProducts`, `getStock`, `createOrder`, `getOrder`, `updateOrder`, `cancelOrder`, `parseInbound`). Páginas e rotas dependem só dela.
- `lib/erp/adapters/not-connected.ts`: adaptador provisório. Valida os dados e responde `NOT_CONNECTED`; não envia, não consulta, não altera estoque.
- `lib/erp/gateway.ts`: executa e registra cada operação em `ErpOperationLog` (sem dados pessoais).
- `lib/services/erp-sync-service.ts`: regras de envio (reserva atômica contra duplicidade, só com pagamento aprovado, `NOT_CONNECTED` não conta como tentativa), consulta, atualização, cancelamento e eventos recebidos (idempotentes e com transições de status validadas).

### Fluxo de pedidos
1. Carrinho no navegador → 2. login → 3. endereço → 4. servidor recalcula valores → 5. forma de pagamento → 6. pedido gravado (`AWAITING_PAYMENT` / `PENDING` / `NOT_SENT`) → 7. pagamento (futuro: Mercado Pago chama `applyPaymentUpdate`) → 8. com pagamento aprovado o pedido vira `CONFIRMED` e pode ser enviado ao ERP → 9. o ERP cuida do estoque dele → 10. o site guarda `erpOrderId` e recebe atualizações.
Repetir o envio do pedido (clique duplo, nova tentativa, chamadas simultâneas) devolve o mesmo pedido, pela chave de idempotência. **Nenhuma baixa de estoque é feita no site.**

### Variáveis de ambiente
Modelo em `.env.example` (nunca versione o `.env`).

| Variável | Obrigatória | Para quê |
| --- | --- | --- |
| `DATABASE_URL` | sim | conexão com o PostgreSQL |
| `INTERNAL_API_TOKEN` | para usar as rotas internas | mínimo de 32 caracteres |
| `ERP_INBOUND_TOKEN` | para receber atualizações do ERP | mínimo de 32 caracteres |
| `ERP_ADAPTER` | não | hoje só `not-connected` |
| `TEST_DATABASE_URL` | só para testes de integração | banco **separado**, com "test" no nome (o conteúdo é apagado) |

### Como configurar e executar o banco
```bash
cp .env.example .env              # preencha as variáveis
docker compose up -d              # PostgreSQL local (cria também o banco de testes)
npm ci                            # instala e gera o cliente do Prisma
npm run db:deploy                 # aplica as migrações
npm run db:seed                   # carrega o catálogo (pode repetir à vontade)
npm run dev
```
**Primeira vez na sua máquina (item 5 das decisões):** com o banco vazio, rode `npm run db:migrate`. O esperado é aplicar a migração `init` e **não** propor nenhuma migração nova. Se propuser, é diferença de convenção entre o meu SQL e o gerador do Prisma; aceite a migração corretiva e me avise.

### Como testar os fluxos
```bash
npm test                          # sem TEST_DATABASE_URL: 55 testes unitários; os de banco são pulados
# com banco de testes (defina TEST_DATABASE_URL e aplique as migrações nele):
DATABASE_URL=$TEST_DATABASE_URL npm run db:deploy
npm test                          # 174 testes, incluindo os de integração
```
Teste manual: cadastre-se em `/cadastro`, adicione um produto, finalize em `/checkout` e abra o pedido. Para o ERP: `curl -H "Authorization: Bearer $INTERNAL_API_TOKEN" http://localhost:3000/api/integrations/erp/status`.

### Testes realizados
- **112 testes automatizados passando** (22 unitários + 90 de integração em PostgreSQL 16): conexão, seed idempotente, criação e consulta de usuários, cadastro e login, bloqueio por tentativas, sessões, proteção de rotas privadas, endereços e isolamento entre clientes, persistência e relacionamento de pedidos/itens/pagamentos, idempotência (sequencial e simultânea), webhooks de pagamento, contratos e rotas do ERP, adaptador provisório, envio duplicado, falhas, cancelamentos e eventos recebidos.
- **Roteiro de ponta a ponta no navegador** (servidor de produção + banco real, mais de 40 verificações, com o layout conferido em 320, 360, 768 e 1280 px): rotas privadas, cadastro e login reais, perfil, troca de senha, endereços, pedido pelo checkout, clique triplo gerando um só pedido, outro cliente recebendo 404, logout, redirecionamento externo bloqueado, bloqueio por tentativas e API do ERP.
- `npx tsc --noEmit` e `npm run lint` sem erros; `npm run build` passa **sem banco** (com as fontes do Google neutralizadas numa cópia, porque meu ambiente as bloqueia).
- **Bugs encontrados pelos próprios testes e corrigidos:** atualização de estoque que não reconhecia a variação quando o ERP enviava SKU e id juntos; função usada no servidor dentro de módulo de cliente; cookie de sessão que não era apagado no logout em produção (prefixo `__Host-`).
- `npm audit`: 0 vulnerabilidades em produção (a dependência `effect`, usada pela CLI do Prisma, foi fixada em versão corrigida por `overrides`); restam 2 de baixa/moderada gravidade em ferramentas de desenvolvimento.

### Arquivos
- **Novos:** `prisma/` (schema, migração, seed), `prisma.config.ts`, `proxy.ts`, `docker-compose.yml`, `.env.example`; `lib/db`, `lib/auth`, `lib/validation`, `lib/services`, `lib/erp`, `lib/api`, `lib/env.ts`, `lib/errors.ts`, `lib/forms.ts`, `lib/format.ts`, `lib/order-status.ts`, `lib/order-whatsapp.ts`; `app/actions`, `app/api/integrations/erp`, `app/pedidos/[code]`; `components/auth`, `components/account` (formulários, abas, tabs.ts), `components/checkout/CheckoutClient.tsx`; `tests/integration`; `styles/orderPage.css`.
- **Alterados:** páginas de login, cadastro, esqueci-senha, minha-conta e checkout; `CheckoutForm`, `CheckoutSummary`, `OrdersTab`, `ProfileTab`, `AddressesTab`, `Navbar` (ícone da conta leva a `/minha-conta`), estilos de conta, auth e checkout, `eslint.config.mjs`, `.gitignore`, `package.json`.
- **Removidos:** `components/info/PreviewNotice.tsx` (aviso de área demonstrativa, já sem uso) e `lib/order-message.ts` (mensagem de pedido por WhatsApp, substituída por `lib/order-whatsapp.ts`).

### O que ainda está simulado ou pendente
- **ERP:** adaptador provisório; nenhum pedido é enviado e nenhum estoque é consultado de verdade.
- **Mercado Pago / pagamento online:** não implementado; o pagamento é combinado pelo WhatsApp. `applyPaymentUpdate` e as tabelas de pagamento estão prontas, mas sem endpoint público.
- **Recuperação de senha por e-mail, verificação de e-mail e e-mails de pedido:** dependem de um serviço de e-mail.
- **Favoritos:** aba ainda sem funcionalidade.
- **Vitrine lê `data/products.ts`**, não o banco.
- **Frete por CEP e valor do frete pago:** estrutura pronta em `lib/shipping/` (veja a Etapa 4); valor não definido.
- **Painel administrativo:** não existe. Por isso há o papel `ADMIN` no banco, mas nenhuma tela o usa.
- **Limites de tentativas** usam o IP informado pelo proxy (`x-forwarded-for`); em produção, publique atrás de um proxy confiável.

### O que depende da documentação real do ERP
Autenticação e URLs; formato de produtos, estoque e pedidos; como o ERP identifica clientes, produtos e variações (e o mapeamento SKU ↔ código do ERP); quando e como o ERP baixa o estoque; vocabulário de status de pedido e como eventos chegam ao site (webhook, consulta periódica ou ambos); idempotência e limites do ERP. Com isso, basta criar um adaptador em `lib/erp/adapters/`, registrá-lo em `lib/erp/index.ts` e ajustar o `parseInbound`; rotas, serviços, páginas e testes de contrato já existem.

## Etapa 4 — Checkout, CEP e estrutura de frete (concluída)

> **O que NÃO está implementado:** nenhum provedor real de frete (Correios, Melhor Envio etc.), nenhuma tarifa, nenhum prazo de entrega e nenhum peso/dimensão de produto. A estrutura está pronta e o provedor provisório **nunca devolve tarifa**: abaixo de R$ 399 o frete fica "a calcular".

### Consulta de CEP: ViaCEP
- **Serviço escolhido: ViaCEP** (https://viacep.com.br), gratuito e sem chave de API. Conferi na documentação oficial: `GET /ws/{cep}/json/`; CEP inexistente responde `{"erro": "true"}`; formato inválido responde 400; o próprio site avisa que uso massivo pode ser bloqueado.
- **A consulta é feita pelo servidor**, em `GET /api/cep/[cep]`, e não pelo navegador. Assim o formato é validado no servidor, há cache (24 h para CEP encontrado, 1 h para inexistente; falhas nunca são guardadas), limite de 60 consultas por IP a cada 10 minutos e nenhuma dependência de CORS. Consultas simultâneas do mesmo CEP viram uma só.
- **Tratamento de problemas:** CEP inválido (400), inexistente (404), serviço fora do ar (503), lentidão (504, tempo máximo de 4 s, configurável), resposta quebrada ou grande demais (tratada como indisponível), campos vazios (CEP geral de município: preenche cidade e UF e avisa que rua/bairro são manuais). Texto vindo do serviço é limpo (caracteres de controle) e limitado em tamanho.
- **Uma falha nunca impede o endereço manual:** os campos continuam editáveis e o botão de salvar nunca é bloqueado. O que o cliente digitou não é sobrescrito por uma nova consulta.
- **Troca de serviço:** a interface `CepProvider` (`lib/cep/provider.ts`) permite trocar ou acrescentar um serviço de reserva sem mexer em telas.
- **Validação no servidor:** além da consulta, todo CEP salvo passa por `isValidCep` (8 dígitos e faixa dos Correios, a partir de 01000-000) no cadastro de endereço.
- **Limitação deste teste:** meu ambiente não acessa a internet, então **o ViaCEP real não foi chamado**. Os testes usam respostas simuladas no formato documentado (testes unitários) e um servidor de mentira com o mesmo formato (roteiro no navegador). Faça uma consulta real na sua máquina (`/api/cep/18200170`) para confirmar.

### Estrutura de frete (`lib/shipping/`)
- `index.ts`: regra comercial pura, usada igualmente por carrinho, checkout, página do produto e servidor (`quoteShipping`, `remainingForFreeShipping`, `SHIPPING_PENDING_NOTICE`, tipos `ShippingRequest` e `ShippingItem`). A antiga `lib/shipping.ts` virou este módulo, sem estruturas paralelas.
- `provider.ts`: interface `ShippingProvider` (mesma ideia dos adaptadores do ERP), com `ShippingOption` (modalidade, valor, prazo estimado, transportadora).
- `providers/not-configured.ts`: **provedor provisório, sem tarifa**. `providers/flat-rate.ts`: tarifa única, só existe se `COMMERCE.paidShippingFeeCents` tiver um valor real.
- `registry.ts`: escolhe o provedor ativo. `calculate.ts` (servidor): aplica a regra e consulta o provedor.
- **Regras (testadas):** subtotal ≥ R$ 399,00 → frete grátis, sem consultar provedor; abaixo disso, sem tarifa → `pending` (valor `null`), com tarifa → `paid`. O limite usa o subtotal **antes** do desconto PIX. O desconto PIX (5%) incide só nos produtos. Com frete pendente o total é **parcial** e a tela diz que ainda não é definitivo.
- **Preparado para o futuro:** a requisição aceita CEP de origem (por padrão o da loja, `config/store.ts`), CEP de destino, itens com peso e dimensões, e a resposta aceita modalidades e prazos. `missingShippingData` lista o que falta no catálogo.
- **Banco** (migração `20261216000000_shipping_fields`): `Product.weightGrams/lengthMm/widthMm/heightMm` (todos **nulos**: a loja não informou nada e nada foi estimado) e, no pedido, `shippingProvider`, `shippingService`, `shippingDaysMin/Max` e `requestHash`. Prazo e modalidade só são preenchidos quando um provedor real os informar.

### Alterações no checkout
- **Endereço:** CEP com máscara e consulta automática ao completar 8 dígitos (e botão "Buscar CEP"); rua, bairro, cidade e UF preenchidos quando disponíveis; número e complemento manuais; feedback de carregamento. No checkout o cliente seleciona um endereço salvo, cadastra outro, ou edita o selecionado, e o endereço usado na compra fica indicado. **Endereços idênticos não são duplicados** (ignora acentos, maiúsculas e a identificação). O pedido continua guardando uma **cópia** do endereço.
- **Valores calculados no servidor:** a prévia do checkout (`quoteOrderAction`) e a criação do pedido usam a **mesma função** (`quoteOrder`), em centavos, com preços do banco. O navegador só envia produto, cor, tamanho, quantidade, forma de pagamento e o id do endereço; preço, desconto, frete e total enviados são descartados. Se os preços locais estiverem desatualizados, o resumo avisa.
- **Resumo:** produtos com variação (cor e tamanho) e quantidade, subtotal, desconto PIX (só nos produtos), frete grátis ou "a calcular", total (ou "total parcial"), aviso de frete pendente e quanto falta para o frete grátis. Cartão: "em até 10x", sem prometer "sem juros".
- **Carrinho e página do produto:** mesmas regras e mesmo aviso. A caixa de CEP do produto agora confirma a cidade pelo serviço (se o serviço falhar, ainda mostra o frete) e diz "frete a calcular" quando for o caso.
- **Pedido e WhatsApp:** pedido com frete pendente é registrado como `PENDING_QUOTE` (nunca vira frete grátis), ganha o evento "Frete a calcular" na linha do tempo e a tela e a mensagem do WhatsApp avisam que a loja confirmará o valor. Continua `AWAITING_PAYMENT` / `PENDING` / `NOT_SENT`: nunca pago nem enviado ao ERP.
- **Cliques repetidos e idempotência:** botão bloqueado durante o envio; a chave de idempotência só é reaproveitada para a mesma tentativa (se algo mudar, gera outra); e o servidor **recusa a mesma chave com conteúdo diferente** (`IDEMPOTENCY_KEY_REUSED`, 409), além de devolver o mesmo pedido para a mesma chave e o mesmo conteúdo.

### Rotas criadas ou modificadas
| Rota | O que mudou |
| --- | --- |
| `GET /api/cep/[cep]` | **nova**: consulta de CEP pelo servidor (cache, limite por IP, erros padronizados) |
| `GET /api/integrations/erp/orders` | novo filtro `?shippingStatus=PENDING_QUOTE` e o status do frete na lista, para a loja localizar pedidos com frete a confirmar |
| Ação `quoteOrderAction` | **nova**: prévia dos valores do checkout (exige login; o endereço precisa ser do cliente) |
| Ação `saveAddressAction` | devolve o id do endereço salvo e não duplica endereços idênticos |

### Variáveis de ambiente novas (opcionais)
`VIACEP_BASE_URL` (padrão `https://viacep.com.br/ws`; serve para testes) e `CEP_TIMEOUT_MS` (padrão 4000, entre 500 e 15000). Modelo em `.env.example`.

### Testes realizados
- **174 testes automatizados passando** (55 unitários, que rodam sem banco, e 119 de integração em PostgreSQL 16), dos quais 62 são novos: formato do CEP; ViaCEP com respostas simuladas (sucesso, inexistente, HTTP 400/5xx/429, campos vazios, JSON quebrado, resposta grande, falha de rede, tempo esgotado, limpeza de texto); serviço de CEP (inválido, inexistente, indisponível, cache, consultas simultâneas); regra de frete (limite de R$ 399, sem tarifa, tarifa fixa, várias opções, provedor com falha, CEP de origem e destino, dados faltantes); desconto PIX só nos produtos e limite antes do desconto; paridade entre carrinho e servidor; frete pendente, grátis e pago gravados no pedido; manipulação de preço, desconto, frete e total pelo navegador; idempotência com conteúdo diferente e simultânea; endereços (duplicados, isolamento entre clientes, cópia no pedido, edição); rota `/api/cep` (válido, inválido, inexistente, falha, geral, limite por IP, erro interno sem vazar detalhes).
- **Roteiro no navegador** (servidor de produção, banco real e ViaCEP simulado, 48 verificações) e o roteiro da Parte 3, repetido: tudo passou. Layout conferido em 320, 360, 768 e 1280 px.
- `npx tsc --noEmit`, `npm run lint` e `npm run build` (sem banco) sem erros; `npm audit` sem vulnerabilidades em produção.
- **Bugs encontrados pelos próprios testes e corrigidos:** formulários aninhados no checkout (o formulário de endereço ficava **dentro** do formulário do pedido; o navegador enviava o formulário errado e o endereço não era salvo no checkout, defeito que vinha da Parte 3); UF inválida aceita por truncamento; estilos dos botões e do CEP ausentes no checkout. Dois testes antigos de endereço foram ajustados porque criavam endereços idênticos que só diferiam pelo nome, o que agora é (intencionalmente) tratado como duplicata.
- **A migração desta etapa também foi escrita à mão**, no padrão do Prisma, pelo mesmo motivo da Parte 3. Rode `npm run db:migrate` e confirme que o Prisma não propõe migração nova.

### O que ainda depende de informações comerciais
- **Valor do frete abaixo de R$ 399** (tarifa única, tabela por região ou provedor): hoje fica "a calcular". Quando houver tarifa fixa, basta preencher `COMMERCE.paidShippingFeeCents`.
- **Como a loja confirma o frete de pedidos pendentes**: hoje o cliente combina com a loja pelo WhatsApp e não existe ferramenta para registrar o valor no pedido (depende de decisão da loja; no painel administrativo ou numa rota de operador).
- **Peso e dimensões** (embalagem) de cada produto, e **prazo de entrega**: nada foi estimado.
- **Prazo de produção** e condições do parcelamento em até 10x (juros), como antes.

### O que ainda depende de um provedor real de frete
Escolher e contratar (Correios, Melhor Envio, transportadora própria etc.), credenciais, regras de embalagem, e implementar a classe em `lib/shipping/providers/` registrando-a em `lib/shipping/registry.ts`. As telas, o pedido, as rotas e os testes de regra já funcionam com qualquer provedor.

### Riscos e limites conhecidos
- O ViaCEP é gratuito e sem garantia de disponibilidade; para uso em produção em escala, vale um serviço de reserva (a interface já permite).
- O limite por IP usa `x-forwarded-for`: publique atrás de um proxy confiável.
- O CEP é validado quanto ao formato e à existência (quando o serviço responde), mas **não** se o CEP pertence à UF informada.

## Pendências comerciais (aguardam os proprietários)
1. **Instagram e Facebook oficiais.** Em `STORE.social`, trocar `null` pelo endereço para os ícones voltarem ao rodapé e ao contato. Os dois perfis usados antes eram diferentes entre si (`estacao.country` no rodapé e `estacaocountry` no contato).
2. **Central de trocas `countrystyle.troque.app.br`.** Segue fora do site.
3. **Política de trocas.** Confirmar o prazo de 7 dias, a primeira troca com reenvio grátis e as condições do produto. O texto antigo está em `docs/pendencias/politica-de-trocas-original.md`.
4. **Cartão de débito.** Removido dos textos. Se for aceito, incluir em `COMMERCE.paymentMethods` e nas páginas.
5. **Garantia e cancelamento.** Textos definitivos. Hoje as páginas citam só o CDC e a orientação de falar com a equipe.
6. **Frete pago** (valor ou tabela), **peso e dimensões dos produtos**, **prazo de entrega**, **prazo de produção** e **aprovação do pedido pelo WhatsApp** como solução provisória.
7. **Fotos** dos produtos 6, 9, 11, 13, 15 e 16.

### Pontos que recomendo validar com a contabilidade ou um advogado (não alterados)
- A Política de Privacidade é um texto genérico longo: cita coleta de geolocalização, cookies e compartilhamento com "grupo corporativo" que o site não faz hoje, e trata a simples navegação como aceite. Revisar antes do lançamento, junto com a LGPD.
- Exibir razão social, CNPJ e endereço em local visível (hoje só aparecem na Privacidade e no Contato). O comércio eletrônico tem regras de identificação do fornecedor (Decreto 7.962/2013).
- Avaliações (estrelas e notas) são valores fixos no cadastro, não de clientes: podem induzir o consumidor a erro. Sugiro remover ou rotular até existirem avaliações reais.
- Descrições dizem "couro legítimo", "banhada a ouro" e "felt premium": confirmar com o fornecedor.
- "Desde 2012", "12 anos de tradição" e "Há mais de uma década" (home e rodapé) e "Entrega para todo o Brasil": confirmar.
- O horário de atendimento (seg–sex 9h–18h, sáb 9h–16h30) e o telefone fixo já constavam nas páginas e foram mantidos; confirmar.

## Ainda simulado ou ausente (visão geral)
- Integração real com o ERP e Mercado Pago (veja a Etapa 3 acima).
- Botão de favoritar nos cards não salva nada.
- Avaliações dos produtos são valores fixos no cadastro, não de clientes.
- Cards da listagem adicionam com cor e tamanho pré-selecionados (o primeiro de cada).
- Cálculo de frete por CEP, painel administrativo e e-mails.
- Acessibilidade completa, modo escuro e cabeçalhos de segurança: etapa de lançamento.

## Plano
1. Estabilização — **concluída**
2. Conteúdo e consistência — **concluída**
3. Banco, contas, pedidos e camada genérica de ERP — **concluída** (integração real pendente)
4. Checkout, consulta de CEP e estrutura de frete — **concluída** (provedor real de frete e tarifas pendentes)
5. Mercado Pago (respeitando PIX 5%, 10x e sem boleto)
6. Integração real com o ERP (depende da documentação)
7. Administração
8. Lançamento
