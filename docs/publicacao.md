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

1. Na Vercel, em **Settings → Domains**, adicione `estacaocountry.com.br` e `www.estacaocountry.com.br`, com o `www` como principal e o outro redirecionando para ele.
2. No Registro.br, na parte de **DNS** do domínio, abra **Configurar endereçamento → Modo avançado** e crie os dois registros que a Vercel mostrar:
   - sem `www` (nome vazio): tipo **A**
   - `www`: tipo **CNAME**
3. Aguarde: pode levar algumas horas. Quando `https://www.estacaocountry.com.br` abrir, crie `SITE_URL` e faça outro Redeploy.

Não troque os servidores DNS pelos da Vercel: ela não tem zona criada para este domínio. Os registros do e-mail (Resend) também serão criados no Registro.br.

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
