---
name: frontend
description: Padrão de interface da Estação Country (loja country em Next.js 16). Use sempre que for criar, alterar ou revisar telas, componentes, CSS, layout responsivo, imagens, acessibilidade ou textos visíveis da vitrine, do checkout, da conta do cliente ou do painel da loja.
---

# Frontend: padrão de interface da Estação Country

Objetivo: telas com cara de loja profissional, **consistentes entre si**, rápidas no celular (é de onde vem a maior parte do tráfego do Google Ads) e acessíveis. A identidade é country: marrom-café, dourado e creme, títulos com serifa. **Não redesenhe por gosto**: mudança visual perceptível em tela existente só com aprovação do usuário, mostrando antes e depois.

## Onde as coisas ficam
- CSS: um arquivo por componente em `styles/`, importado pelo componente. Tailwind 4 está instalado; use utilitários só para ajustes de layout pontuais, nunca para cor ou tipografia fora das variáveis.
- **Variáveis de design: `app/globals.css`** (bloco `:root`). É a única fonte de cores, fontes, tamanhos de texto, espaços, cantos e sombras. Leia esse bloco antes de escrever CSS. Ainda há valores avulsos antigos em `styles/`: ao mexer num arquivo, troque os que tocar pelas variáveis equivalentes (sem mudar o visual).
- Componentes em `components/<área>/`; páginas em `app/`. Textos em português do Brasil.
- Next.js 16: confira em `node_modules/next/dist/docs/` antes de usar uma API. Ex.: em `next/image`, `priority` está obsoleto; use `preload` (ou `loading="eager"`/`fetchPriority="high"`) só na imagem principal acima da dobra.

## Regras de estilo
1. **Cores só por variável** (`var(--color-...)`). Nada de hex novo. Precisa de uma cor que não existe? Proponha a variável, não escreva o valor solto. Transparências: `color-mix(in srgb, var(--color-...) 12%, transparent)`.
2. **Semântica antes de paleta:** para texto, fundo, borda, destaque e estados use as variáveis semânticas (`--color-text`, `--color-surface`, `--color-accent`, `--color-success`...). As de paleta (`--color-brown-700` etc.) são para casos que nenhuma semântica cobre.
3. **Tipografia:** `--font-heading` (serifa) em títulos; `--font-body` no resto. Tamanhos pela escala `--text-*`; nada de tamanho avulso como `0.82rem`.
4. **Espaços, cantos e sombras** pelas variáveis `--space-*`, `--radius-*`, `--shadow-*`.
5. **Tamanhos de tela (só estes):** `480px` (celular pequeno), `640px` (celular), `768px` (tablet em pé), `900px` (tablet deitado/notebook pequeno), `1024px`, `1280px`, sempre com `max-width` ou `min-width` desses valores. Mobile primeiro em código novo (`min-width`).
6. **Sem modo escuro:** a loja não tem tema escuro; não use `prefers-color-scheme`.

## Toda tela nova precisa ter
- **Estados:** carregando, vazio, erro (com o que fazer a seguir) e sucesso. Ação assíncrona desabilita o botão e mostra que está em andamento; nunca deixa clicar duas vezes.
- **Acessibilidade:** contraste mínimo AA (4,5:1 em texto comum); foco visível em tudo que é clicável; navegação completa por teclado; `label` em todo campo; erros de formulário ligados ao campo (`aria-describedby`) e anunciados (`role="alert"`/`aria-live`); `alt` descritivo em imagens de produto e `alt=""` nas decorativas; um `h1` por página e títulos em ordem.
- **Toque:** alvos clicáveis com pelo menos 44 × 44 px no celular; nada depende de hover.
- **Desempenho:** imagens com `next/image`, `width`/`height` (ou `fill` com `sizes`) para não haver "pulo" de layout; só a imagem principal com prioridade; nada de biblioteca nova só para um efeito.
- **Textos:** claros e honestos. Nunca prometer o que o sistema não garante (ex.: "sem juros", prazos, estoque). Preços sempre formatados por `lib/money.ts`.

## E-commerce (vitrine, produto, carrinho, checkout)
- Preço, desconto PIX e parcelamento sempre visíveis perto do botão de compra; regras comerciais vêm da configuração (`config/commerce.ts`), nunca escritas no texto à mão.
- O que gera confiança deve estar visível: frete e prazo, trocas, formas de pagamento, contato/WhatsApp.
- Nada de avaliações, selos ou números inventados.

## Painel da loja
- Tabelas densas e legíveis: cabeçalho fixo, números alinhados à direita, datas no formato brasileiro, ação principal por linha.
- Filtros e busca no topo; paginação no servidor.
- Status com selo (cor + texto, nunca só cor), usando as variáveis de estado.
- Ações destrutivas ou que enviam algo para fora (ex.: enviar ao sistema da loja) pedem confirmação dizendo o que vai acontecer.
- Toda checagem de permissão é no servidor; esconder um botão não é segurança.

## Como dar uma tela por pronta
1. `npm run typecheck` e `npm run lint` limpos.
2. Abrir no navegador (servidor de desenvolvimento) e conferir com captura de tela em **375 px, 768 px e 1280 px**: nada cortado, sem rolagem horizontal, textos legíveis.
3. Percorrer a tela só com o teclado (Tab/Enter/Esc).
4. Conferir os estados vazio, erro e carregando.
5. Se mudou uma tela existente, comparar antes e depois e relatar o que mudou visualmente.
