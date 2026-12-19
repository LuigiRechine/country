# Publicar na Vercel

Site e banco em São Paulo. Endereço final: `https://www.estacaocountry.com.br`.

Cada push na `master` publica o site, atualiza as tabelas e sincroniza os produtos, sem apagar pedidos nem clientes. Nunca coloque senhas ou chaves no Git nem em conversas.

## 1. Criar o banco

1. Na Vercel, abra o projeto `country` → **Storage** → **Create Database** → **Neon**.
2. Região: **São Paulo**. Não dá para mudar depois.
3. Deixe **Auth** desligado: o site tem o próprio login.
4. Plano: o gratuito serve para testar. Antes de vender, mude para o **Launch**, que guarda até 7 dias de histórico para recuperação.
5. Conecte ao projeto `country` e marque **só Production**. Se Preview ficar marcado, versões de teste do site usariam o banco real.

A Vercel cria `DATABASE_URL` e `DATABASE_URL_UNPOOLED` sozinha. Não precisa copiar nada.

## 2. Variáveis

Em **Settings → Environment Variables**, só para **Production**:

| Variável | Valor |
|---|---|
| `CRON_SECRET` | um texto aleatório de 32 caracteres ou mais |
| `SITE_URL` | `https://www.estacaocountry.com.br`, depois que o domínio funcionar |

Para gerar o texto aleatório:

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"
```

Mercado Pago, Correios, e-mail e WhatsApp entram depois, com os nomes do `.env.example`.

## 3. Publicar e conferir

1. Em **Deployments**, no último, escolha **Redeploy**.
2. Abra `/api/health` no site: deve aparecer `{"ok":true}`.
3. Crie uma conta e faça um pedido de teste.

## 4. Domínio

1. Na Vercel, em **Settings → Domains**, adicione `estacaocountry.com.br` e aceite também o `www`.
2. Deixe o `www` como principal e o endereço sem `www` redirecionando para ele.
3. Escolha a opção de usar os servidores DNS da Vercel (**Vercel DNS**).
4. No Registro.br, abra o domínio → **Alterar servidores DNS** e informe os dois que a Vercel mostrar (normalmente `ns1.vercel-dns.com` e `ns2.vercel-dns.com`).
5. Aguarde: pode levar algumas horas. Depois crie `SITE_URL` e faça outro Redeploy.

Assim a Vercel cria os registros do site sozinha. Os registros do e-mail (Resend) serão adicionados depois, na própria Vercel.

## 5. Conta do lojista no painel

1. Cadastre a conta da loja pelo site.
2. Na Vercel, abra **Storage** → o banco → **Open in Neon** → **SQL Editor** e rode, com o e-mail certo:

```sql
UPDATE "User" SET role = 'ADMIN' WHERE email = 'email-da-loja@exemplo.com';
```

3. Saia da conta e entre de novo. O painel fica em `/painel`.

## Antes de vender

- **Vercel Pro:** o plano gratuito é só para uso não comercial.
- Banco no plano **Launch**.
- Com o Pro, trocar o horário da rotina em `vercel.json` para `*/10 * * * *`. No plano gratuito, esse valor faz a publicação falhar.
- Credenciais de produção do Mercado Pago da loja, com `MERCADOPAGO_MODE=production` e o webhook apontando para `https://www.estacaocountry.com.br/api/webhooks/mercadopago`.
- Variáveis dos Correios, e-mail e WhatsApp ([avisos.md](avisos.md)).
- Conferir se o formulário de cartão abre no endereço final.
