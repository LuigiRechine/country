# Revisão das políticas com o jurídico

Proposta de 2026-12-19, **ainda não aprovada nem publicada**. Textos próprios, montados a partir da lei, das regras já definidas da loja e da comparação com outras lojas. A referência principal é a Country Style.

Os textos foram preparados com pesquisa, não por advogado. Os prazos ficam em `config/policies.ts`.

**Como usar:** marque cada ponto como aprovado ou escreva a mudança na coluna "Decisão".

## 1. Onde não seguimos a Country Style

Nestes pontos a política dela parece contrariar o Código de Defesa do Consumidor (CDC). Seguimos a lei.

| Nº | Assunto | Country Style | Nossa proposta | Motivo | Decisão |
|---|---|---|---|---|---|
| 1 | Frete da compra, no arrependimento | Não devolve | Devolve tudo, inclusive o frete | CDC, art. 49, parágrafo único: devolver os valores pagos, a qualquer título | |
| 2 | Pedido cancelado depois do envio | Desconta o frete | Devolve tudo | Mesmo motivo: o cliente ainda está no prazo de desistir | |
| 3 | Garantia | Em geral, 30 dias | 90 dias para produtos duráveis; em defeito oculto, o prazo conta de quando aparece | CDC, art. 26, II e § 3º | |
| 4 | Defeito sem conserto e sem outro igual | Crédito na loja | O cliente escolhe: outro produto, dinheiro de volta ou abatimento | CDC, art. 18, § 1º | |
| 5 | Custo da análise quando não há defeito | Pode cobrar | Não cobra | Prudência. O jurídico pode avaliar se cabe cobrar | |

## 2. Escolhas da loja

A lei deixa a loja decidir. Os valores abaixo são propostas.

| Nº | Assunto | Proposta | Country Style | Outras lojas | Decisão |
|---|---|---|---|---|---|
| 6 | Prazo para trocar tamanho, cor ou modelo | 7 dias corridos | 7 dias úteis | Rodeo West e Armazém Country: 30 dias; Texas Center e SC Moda Country: 7 dias corridos | |
| 7 | Frete da primeira troca | Cliente paga a ida; loja paga o reenvio por PAC | Igual | Texas Center: igual; Rodeo West: troca sem custo | |
| 8 | Reenvio grátis em produto em promoção | Não vale | Não vale | — | |
| 9 | Segunda troca do mesmo pedido | Aceita, com fretes pagos pelo cliente | O texto se contradiz: cobra o frete num trecho e não aceita em outro | Texas Center: cliente paga os dois fretes | |
| 10 | Novo produto mais barato | Cliente escolhe crédito ou reembolso | Crédito ou estorno | Texas Center: só crédito | |
| 11 | Validade do crédito na loja | Não definida no texto | Não informa | Paint Horse: cupom de 30 dias | |
| 12 | Reembolso por PIX | Até 7 dias úteis | Até 7 dias úteis | Texas Center: 48 h úteis; Armazém Country: 10 dias úteis | |
| 13 | Estorno no cartão | Pedido logo; a data na fatura depende do banco | Até duas faturas | Rodeo West e Armazém Country: até duas faturas | |
| 14 | Prazo para postar depois do pagamento | **Não aparece no site: falta a loja informar** | Até 24 horas úteis | — | |
| 15 | Prazo para pagar o pedido | 48 horas | PIX: 2 horas; boleto: 2 dias úteis | — | |
| 16 | Novo frete quando o pacote volta por endereço errado ou ausência | Pode ser cobrado | Não localizado no texto analisado | — | |

Sobre o nº 12: o CDC (art. 49) fala em devolver "de imediato". Vale o jurídico confirmar se 7 dias úteis é aceitável ou se é melhor reduzir.

Sobre o nº 14: o CDC (art. 39, XII) proíbe não informar prazo para cumprir a obrigação. Preencha `dispatchBusinessDays` em `config/policies.ts`, e a frase aparece em Envios.

## 3. Perguntas para o jurídico

### Trocas, devoluções, garantia e cancelamentos
17. A loja paga o frete de volta no arrependimento. É a leitura mais segura do art. 49 do CDC e do art. 5º do Decreto 7.962/2013. Confirmar.
18. Produto devolvido com uso além da prova: a loja pode recusar ou descontar? O texto pede o produto sem uso, mas não promete nem ameaça nada.
19. Roupas, chapéus, cintos e botas como produtos duráveis (90 dias). Confirmar.
20. "Se a análise não encontrar defeito, explicamos por escrito": a loja consegue cumprir?
21. O art. 5º, § 1º, do Decreto permite desistir pela mesma ferramenta da compra. Hoje o pedido é por WhatsApp ou e-mail. É preciso um botão no site?
22. O art. 4º do Decreto exige responder às demandas em até 5 dias. A equipe consegue?

### Privacidade
23. **Razão social:** o site usa "A R L Estacao da Moda LTDA", e o Registro.br mostrou "R L Estacao da Moda LTDA". Conferir no cartão CNPJ. Afeta a Privacidade e o rodapé.
24. Encarregado de dados: a loja se enquadra como agente de pequeno porte (Resolução CD/ANPD nº 2/2022), dispensada de indicar um? O texto oferece e-mail e telefone como canal. Conferir no texto oficial da resolução, que não foi lido na íntegra.
25. O texto não cita os fornecedores pelo nome, só pelo tipo. Citar (por exemplo, a empresa de pagamentos)?
26. Dados fora do Brasil: conferir os contratos da hospedagem, do e-mail e do WhatsApp (LGPD, art. 33).
27. Prazos de guarda de pedidos e notas: definir em anos, com a contabilidade.
28. Registros de acesso: o Marco Civil (art. 15) exige guardar por 6 meses. **Não está confirmado que a hospedagem atual faça isso.** Se a regra se aplicar, será preciso uma solução técnica.
29. Exclusão da conta: hoje o pedido é por e-mail. Não há botão no site.
30. Menores: o texto diz que contas e compras são para maiores de 18 anos. Confirmar.

### O que mudará depois
- **CPF:** quando a nota fiscal pelo sistema da loja for integrada, o site passará a coletar CPF. Incluir em Privacidade.
- **Sistema da loja:** incluir como destinatário dos dados do pedido.
- **Google Ads ou análise de visitas:** exige mudar a parte de cookies e, provavelmente, pedir consentimento.

## 4. O que precisa estar pronto na loja

As páginas prometem coisas que a equipe terá de fazer:

- confirmar por escrito, no mesmo canal, todo pedido de desistência ou cancelamento;
- enviar ao cliente uma forma de postagem já paga no arrependimento e no defeito (ver a logística reversa do contrato dos Correios);
- pedir o estorno logo após o cancelamento ou a chegada do produto;
- analisar defeitos em até 30 dias;
- cuidar do contato com os Correios em atraso ou extravio.

## 5. Fontes

Consultadas em 2026-12-19.

- Country Style: [trocas](https://countrystyle.com.br/politica-de-trocas-e-devolucoes/), [garantia](https://countrystyle.com.br/politica-de-garantia/), [envios](https://countrystyle.com.br/politica-de-envio/), [pagamentos](https://countrystyle.com.br/pagamentos/), [cancelamentos](https://countrystyle.com.br/cancelamentos/), [privacidade](https://countrystyle.com.br/politica-de-privacidade/)
- [Rodeo West](https://www.rodeowest.com.br/trocas-e-devolucoes/), [Texas Center](https://www.texascenter.com.br/trocaedevolucao), [Paint Horse](https://www.painthorsecountry.com.br/pagina/politica-de-trocas-e-devolucoes.html), [Armazém Country](https://www.armazemcountry.com.br/trocas-e-devolucoes/), [SC Moda Country](https://www.scmodacountry.com/trocas-e-devolucoes)
- [Código de Defesa do Consumidor](https://www.planalto.gov.br/ccivil_03/leis/l8078compilado.htm), [Decreto 7.962/2013](https://www.planalto.gov.br/ccivil_03/_ato2011-2014/2013/decreto/d7962.htm), [LGPD](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm), [Marco Civil](https://www.planalto.gov.br/ccivil_03/_ato2011-2014/2014/lei/l12965.htm)

O texto antigo de trocas da loja continua em [politica-de-trocas-original.md](politica-de-trocas-original.md).
