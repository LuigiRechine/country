import './env';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { hasTestDb } from './env';
import { prisma } from '@/lib/db/client';
import { AppError } from '@/lib/errors';
import { hashPassword, needsRehash, verifyPassword } from '@/lib/auth/password';
import { createSession, destroyOtherSessions, destroySession, findSessionUser, hashToken } from '@/lib/auth/session-store';
import { authenticateUser, changePassword, registerUser } from '@/lib/services/auth-service';
import { registerSchema, loginSchema, changePasswordSchema } from '@/lib/validation/auth';
import { safeNext } from '@/lib/auth/dal';
import { resetEverythingAndSeed, resetTransactional, TEST_PASSWORD } from './helpers';

const register = (over: Record<string, string> = {}) =>
  registerUser(registerSchema.parse({ name: 'Maria Souza', email: 'Maria@Example.com', phone: '(15) 99999-8888', password: TEST_PASSWORD, confirmPassword: TEST_PASSWORD, ...over }), 'ip-teste');

describe.skipIf(!hasTestDb)('autenticação e usuários', () => {
  beforeAll(resetEverythingAndSeed);
  beforeEach(resetTransactional);
  afterAll(() => prisma.$disconnect());

  it('cria o usuário com e-mail em minúsculas e senha em hash (nunca em texto puro)', async () => {
    const created = await register();
    const user = await prisma.user.findUniqueOrThrow({ where: { id: created.id } });
    expect(user.email).toBe('maria@example.com');
    expect(user.phone).toBe('15999998888');
    expect(user.role).toBe('CUSTOMER');
    expect(user.passwordHash).not.toContain(TEST_PASSWORD);
    expect(user.passwordHash.startsWith('scrypt$131072$8$1$')).toBe(true);
    expect(await verifyPassword(TEST_PASSWORD, user.passwordHash)).toBe(true);
    expect(await verifyPassword('outra-senha-qualquer', user.passwordHash)).toBe(false);
    expect(user.createdAt).toBeInstanceOf(Date);
  });

  it('o mesmo texto de senha gera hashes diferentes (sal aleatório)', async () => {
    expect(await hashPassword('abcdefghij')).not.toBe(await hashPassword('abcdefghij'));
  });

  it('rejeita e-mail repetido, ignorando maiúsculas', async () => {
    await register();
    await expect(register({ email: 'MARIA@example.com' })).rejects.toMatchObject({ code: 'EMAIL_TAKEN', status: 409 });
    expect(await prisma.user.count()).toBe(1);
  });

  it('faz login e rejeita credenciais erradas com a mesma mensagem', async () => {
    await register();
    const ok = await authenticateUser(loginSchema.parse({ email: ' MARIA@example.com ', password: TEST_PASSWORD }), 'ip-1');
    expect(ok.email).toBe('maria@example.com');

    const wrongPassword = (await authenticateUser(loginSchema.parse({ email: 'maria@example.com', password: 'errada-errada' }), 'ip-1').catch((e) => e)) as AppError;
    const unknownUser = (await authenticateUser(loginSchema.parse({ email: 'ninguem@example.com', password: 'errada-errada' }), 'ip-1').catch((e) => e)) as AppError;
    expect(wrongPassword).toMatchObject({ code: 'INVALID_CREDENTIALS', status: 401 });
    expect(unknownUser.message).toBe(wrongPassword.message);
  });

  it('bloqueia após 5 senhas erradas, mesmo que depois a senha certa seja usada', async () => {
    await register();
    for (let i = 0; i < 5; i++) {
      await expect(authenticateUser(loginSchema.parse({ email: 'maria@example.com', password: 'errada-errada' }), `ip-${i}`)).rejects.toMatchObject({ code: 'INVALID_CREDENTIALS' });
    }
    await expect(authenticateUser(loginSchema.parse({ email: 'maria@example.com', password: TEST_PASSWORD }), 'ip-novo')).rejects.toMatchObject({ code: 'TOO_MANY_ATTEMPTS', status: 429 });
    // O banco não guarda e-mail nem IP em texto claro.
    const keys = await prisma.authThrottle.findMany();
    expect(keys.length).toBeGreaterThan(0);
    expect(keys.every((k) => /^[0-9a-f]{64}$/.test(k.key))).toBe(true);
  });

  it('um login bem-sucedido zera as tentativas falhas', async () => {
    await register();
    for (let i = 0; i < 3; i++) await authenticateUser(loginSchema.parse({ email: 'maria@example.com', password: 'errada-errada' }), 'ip-a').catch(() => undefined);
    await authenticateUser(loginSchema.parse({ email: 'maria@example.com', password: TEST_PASSWORD }), 'ip-a');
    for (let i = 0; i < 4; i++) await authenticateUser(loginSchema.parse({ email: 'maria@example.com', password: 'errada-errada' }), 'ip-b').catch(() => undefined);
    await expect(authenticateUser(loginSchema.parse({ email: 'maria@example.com', password: TEST_PASSWORD }), 'ip-b')).resolves.toBeTruthy();
  });

  it('limita cadastros por IP', async () => {
    for (let i = 0; i < 10; i++) await register({ email: `pessoa${i}@example.com` });
    await expect(register({ email: 'pessoa11@example.com' })).rejects.toMatchObject({ code: 'TOO_MANY_ATTEMPTS' });
  });

  it('valida os dados no servidor', () => {
    expect(registerSchema.safeParse({ name: 'A', email: 'x', password: 'curta', confirmPassword: 'curta' }).success).toBe(false);
    const mismatch = registerSchema.safeParse({ name: 'Maria', email: 'm@e.com', password: TEST_PASSWORD, confirmPassword: 'diferente-123' });
    expect(mismatch.success).toBe(false);
    expect(registerSchema.safeParse({ name: 'Maria', email: 'm@e.com', phone: '123', password: TEST_PASSWORD, confirmPassword: TEST_PASSWORD }).success).toBe(false);
    expect(changePasswordSchema.safeParse({ currentPassword: 'x', newPassword: 'curta', confirmPassword: 'curta' }).success).toBe(false);
  });

  it('sessões: grava só o hash do token, expira e pode ser encerrada', async () => {
    const user = await register();
    const { token } = await createSession(user.id);
    const row = await prisma.session.findFirstOrThrow({ where: { userId: user.id } });
    expect(row.tokenHash).toBe(hashToken(token));
    expect(row.tokenHash).not.toBe(token);

    expect((await findSessionUser(token))?.id).toBe(user.id);
    expect(await findSessionUser('token-que-nao-existe')).toBeNull();

    await prisma.session.update({ where: { id: row.id }, data: { expiresAt: new Date(Date.now() - 1000) } });
    expect(await findSessionUser(token)).toBeNull();
    expect(await prisma.session.count({ where: { userId: user.id } })).toBe(0); // sessão vencida é apagada

    const second = await createSession(user.id);
    await destroySession(second.token);
    expect(await findSessionUser(second.token)).toBeNull();
  });

  it('trocar a senha exige a senha atual e encerra as outras sessões', async () => {
    const user = await register();
    const current = await createSession(user.id);
    const other = await createSession(user.id);

    await expect(changePassword(user.id, changePasswordSchema.parse({ currentPassword: 'errada-errada', newPassword: 'nova-senha-456', confirmPassword: 'nova-senha-456' }), current.token)).rejects.toMatchObject({ code: 'INVALID_CREDENTIALS' });

    await changePassword(user.id, changePasswordSchema.parse({ currentPassword: TEST_PASSWORD, newPassword: 'nova-senha-456', confirmPassword: 'nova-senha-456' }), current.token);
    expect(await findSessionUser(current.token)).not.toBeNull();
    expect(await findSessionUser(other.token)).toBeNull();
    await expect(authenticateUser(loginSchema.parse({ email: 'maria@example.com', password: TEST_PASSWORD }), 'ip-z')).rejects.toBeInstanceOf(AppError);
    await expect(authenticateUser(loginSchema.parse({ email: 'maria@example.com', password: 'nova-senha-456' }), 'ip-z')).resolves.toBeTruthy();
    await destroyOtherSessions(user.id);
    expect(await prisma.session.count()).toBe(0);
  });

  it('reconhece hashes antigos para atualização futura dos parâmetros', async () => {
    expect(needsRehash(await hashPassword('abcdefghij'))).toBe(false);
    expect(needsRehash(await hashPassword('abcdefghij', { N: 2 ** 14, r: 8, p: 1 }))).toBe(true);
    expect(await verifyPassword('abcdefghij', 'formato-invalido')).toBe(false);
  });

  it('só aceita redirecionamento para caminhos internos', () => {
    expect(safeNext('/checkout')).toBe('/checkout');
    for (const bad of ['//evil.com', 'https://evil.com', '/\\evil.com', 'evil', '/a\nb', undefined, null, '']) {
      expect(safeNext(bad as string | null | undefined)).toBe('/minha-conta');
    }
  });
});
