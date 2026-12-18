# Avisos por e-mail e WhatsApp

Sem as variáveis abaixo, o site funciona normalmente e nada é enviado (o painel mostra "canal ainda não configurado").

| Aviso | Quando | Cliente | Loja |
|---|---|---|---|
| Pedido recebido | pedido registrado | e-mail + WhatsApp | |
| Pagamento aprovado | pagamento confirmado | e-mail + WhatsApp | e-mail |
| Prazo vencido | 48 h sem pagamento | e-mail + WhatsApp | |
| Pedido cancelado | cancelado pela loja | e-mail + WhatsApp | |
| Pedido enviado | sistema da loja informa o envio | e-mail + WhatsApp | |

O WhatsApp só é enviado a quem tem telefone cadastrado **e** marcou a autorização (exigência da Meta e da LGPD).

## E-mail (Resend)

1. Crie a conta em resend.com e verifique o domínio da loja (registros DNS).
2. Gere uma chave de API com permissão só de envio.
3. Preencha `RESEND_API_KEY`, `EMAIL_FROM` (um endereço do domínio verificado) e, se quiser, `STORE_NOTIFICATION_EMAIL` e `ALERT_EMAIL`.

Antes de ter o domínio: com `EMAIL_FROM="onboarding@resend.dev"`, o Resend só entrega para o e-mail da própria conta. Serve para testar com um cliente cadastrado com esse e-mail.

## WhatsApp (Cloud API da Meta)

1. Em developers.facebook.com, crie um aplicativo ligado ao portfólio empresarial da loja e adicione o WhatsApp.
2. Cadastre o número. Para usar na API um número que já está no aplicativo WhatsApp Business, a documentação exige um parceiro da Meta; o caminho mais simples é um número separado para os avisos.
3. Cadastre os modelos abaixo com os nomes e textos exatos: categoria **Utilidade**, idioma **Português (BR)**.
4. Depois de aprovados, preencha `WHATSAPP_ACCESS_TOKEN` e `WHATSAPP_PHONE_NUMBER_ID`. Use um token que não expire (usuário do sistema), não o temporário do painel.

A Meta cobra pelo envio conforme a tabela dela: confira antes de ligar.

### `pedido_recebido`

```text
Olá, {{1}}! Recebemos o seu pedido {{2}} na Estação Country, no valor de {{3}}. Ele ainda não está pago. Veja os detalhes e o prazo em Minha Conta, no nosso site.
```

Exemplos: Ana, EC-ABCD2345, R$ 199,90

### `pagamento_aprovado`

```text
Olá, {{1}}! O pagamento do pedido {{2}}, no valor de {{3}}, foi aprovado. Obrigado pela compra! Agora a Estação Country vai preparar o seu pedido.
```

Exemplos: Ana, EC-ABCD2345, R$ 199,90

### `pedido_expirado`

```text
Olá, {{1}}! Não identificamos o pagamento do pedido {{2}} dentro do prazo e ele foi cancelado. Se você já pagou, fale com a Estação Country informando o código do pedido.
```

Exemplos: Ana, EC-ABCD2345

### `pedido_cancelado`

```text
Olá, {{1}}! O pedido {{2}} da Estação Country foi cancelado. O motivo está em Minha Conta, no nosso site. Em caso de dúvida, fale com a nossa equipe.
```

Exemplos: Ana, EC-ABCD2345

### `pedido_enviado`

```text
Olá, {{1}}! O seu pedido {{2}} já saiu da Estação Country. Acompanhe a situação em Minha Conta, no nosso site.
```

Exemplos: Ana, EC-ABCD2345

## Rotina automática

`/api/cron/manutencao` cancela pedidos vencidos, reenvia avisos pendentes e apaga sessões e links vencidos. Exige `CRON_SECRET`.

- O `vercel.json` a agenda uma vez por dia, às 9h UTC (6h em Brasília), que é o limite do plano gratuito da Vercel. No plano pago, `*/10 * * * *` a executa a cada 10 minutos.
- O site também faz esse trabalho quando alguém cria um pedido, abre um pedido vencido ou age no painel, sem esperar o horário.
- No computador: `npm run jobs:run`.
