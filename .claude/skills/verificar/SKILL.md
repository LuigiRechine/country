---
name: verificar
description: Validação técnica padronizada da Estação Country (Git, typecheck, lint, testes unitários e de integração, build, migrações Prisma) com relatório do que passou, falhou ou não foi executado. Só leitura e testes; não corrige nada sem autorização. Uso manual com /verificar.
argument-hint: "[rapido|completo]"
disable-model-invocation: true
---

# /verificar: validação técnica

Modo: `$ARGUMENTS` (vazio = `completo`). O modo `rapido` pula o build e os testes de integração, que entram no relatório como **não executados**.
Execute os passos em ordem, no Bash, a partir da raiz do repositório. Uma falha **não interrompe** os passos seguintes, exceto quando uma regra de segurança mandar parar.

## Regras de segurança (inegociáveis)
- **Banco de desenvolvimento** (`estacao_country`): só comandos de leitura (`prisma migrate status`, `prisma migrate diff`). **Nunca** use `migrate dev`, `migrate reset`, `db push`, `db seed`, `TRUNCATE` ou `DROP`.
- Migrações, `npm run db:generate` e qualquer outra correção: só com autorização explícita. Relate o problema e pare ali.
- Nada de `git reset --hard`, `git clean`, `git checkout -- .`, `git restore`, `git stash`, commit ou push.
- Não leia, não exiba e não altere o `.env`. As URLs de banco só podem aparecer como `host:porta/nome`.
- Não afirme que algo passou se não foi executado. Não corrija erros encontrados sem autorização.
- Se um comando seu alterar um arquivo versionado sem querer (por exemplo, o `next dev` reescreve o `AGENTS.md`), avise no relatório.

## Passos
1. **Git:** rode `git status --short` e `git log -1 --oneline`. Liste os arquivos modificados, novos e removidos. Não sobrescreva nada.
2. **Typecheck:** `npm run typecheck`. Para contar os erros por arquivo, use `npx tsc --noEmit 2>&1 | grep "error TS" | cut -d'(' -f1 | sort | uniq -c`. Se os erros citarem campos do Prisma (por exemplo, "does not exist in type ...CreateInput"), o cliente em `generated/` pode estar desatualizado: sugira `npm run db:generate`.
3. **Lint:** `npm run lint`.
4. **Testes unitários:** `npx vitest run tests/*.test.ts`.
5. **Testes de integração** (pule no modo `rapido`):
   - O Vitest **não lê o `.env`**. Sem `TEST_DATABASE_URL` no ambiente, os testes de integração são pulados em silêncio.
   - Carregue a URL numa variável, sem exibi-la:
     ```bash
     TEST_URL=$(node -e "require('dotenv').config({quiet:true});process.stdout.write(process.env.TEST_DATABASE_URL||'')")
     ```
   - Se a variável estiver vazia, ou se o nome do banco não terminar em `_test`, **pare este passo** e relate.
   - Confira se o Postgres está rodando: `docker ps --filter name=country-db-1 --format "{{.Status}}"`.
   - Veja se há migrações pendentes no banco de teste: `DATABASE_URL="$TEST_URL" npx prisma migrate status`. Se houver, relate e peça autorização para `DATABASE_URL="$TEST_URL" npx prisma migrate deploy` (só no banco de teste).
   - Rode os testes: `TEST_DATABASE_URL="$TEST_URL" npx vitest run tests/integration`.
   - Confirme no resultado que nenhum teste ficou como `skipped`.
6. **Build** (no modo `completo`, ou quando houver alterações em `app/`, `components/`, `lib/`, `config/` ou `next.config.ts`): `npm run build`. Não rode o build com o `next dev` ativo.
7. **Prisma** (quando `prisma/` aparecer no `git status` ou houver erros de tipo do Prisma):
   - `npx prisma migrate status` (banco de desenvolvimento, só leitura);
   - `npx prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --script`: a saída deve estar vazia ou ser igual ao conteúdo das migrações pendentes;
   - em `prisma/migrations/` não pode haver `DROP` nem `ALTER ... TYPE` sem autorização.

## Relatório (formato fixo)
| Verificação | Resultado | Detalhe |
|---|---|---|

- **Resultado:** ✅ passou · ❌ falhou · ⏭️ não executado (diga o motivo) · ⚠️ passou com ressalva.
- Inclua os números reais, por exemplo "174/174, 0 skipped". Nunca estime.
- Depois da tabela, inclua:
  - **Falhas:** arquivo:linha e a causa provável;
  - **Pendências:** o que exige autorização ou ação do usuário;
  - **Git:** o estado final, confirmando que a verificação não alterou nada.
- Termine com uma linha de veredito: "Pronto para commit" só se nada falhou e nenhum passo obrigatório ficou sem executar. Caso contrário, "Não pronto: <motivo>".
