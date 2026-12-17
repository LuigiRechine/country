import { randomBytes, scrypt, timingSafeEqual, type ScryptOptions } from 'node:crypto';

// Parâmetros do scrypt (recomendação OWASP: N=2^17, r=8, p=1). Ficam gravados em cada hash,
// então podem ser aumentados no futuro sem invalidar as senhas existentes.
const PARAMS = { N: 2 ** 17, r: 8, p: 1 } as const;
const KEY_LENGTH = 64;
const MAX_MEMORY = 256 * 1024 * 1024;

const derive = (password: string, salt: Buffer, opts: ScryptOptions) =>
  new Promise<Buffer>((resolve, reject) =>
    scrypt(password.normalize('NFKC'), salt, KEY_LENGTH, { ...opts, maxmem: MAX_MEMORY }, (err, key) =>
      err ? reject(err) : resolve(key),
    ),
  );

/** Formato: scrypt$N$r$p$salt(base64)$hash(base64) */
export async function hashPassword(password: string, params: { N: number; r: number; p: number } = PARAMS) {
  const salt = randomBytes(16);
  const key = await derive(password, salt, params);
  return `scrypt$${params.N}$${params.r}$${params.p}$${salt.toString('base64')}$${key.toString('base64')}`;
}

export async function verifyPassword(password: string, stored: string) {
  const [scheme, n, r, p, saltB64, hashB64] = stored.split('$');
  if (scheme !== 'scrypt' || !hashB64) return false;
  const N = Number(n), R = Number(r), P = Number(p);
  if (!Number.isInteger(N) || N < 2 ** 14 || N > 2 ** 20 || !Number.isInteger(R) || !Number.isInteger(P)) return false;
  const expected = Buffer.from(hashB64, 'base64');
  const actual = await derive(password, Buffer.from(saltB64, 'base64'), { N, r: R, p: P });
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

export const needsRehash = (stored: string) => !stored.startsWith(`scrypt$${PARAMS.N}$${PARAMS.r}$${PARAMS.p}$`);

let dummyHash: Promise<string> | null = null;

/** Gasta o mesmo tempo de uma verificação real quando o e-mail não existe (evita revelar contas). */
export async function verifyAgainstDummy(password: string) {
  dummyHash ??= hashPassword('senha-inexistente-para-igualar-tempo');
  await verifyPassword(password, await dummyHash);
}
