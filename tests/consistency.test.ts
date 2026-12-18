import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { COMMERCE } from '@/config/commerce';
import { STORE } from '@/config/store';

const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((f) => {
    const path = join(dir, f);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });

// O painel da loja (só para o lojista) fica de fora: ele cita o Mercado Pago de propósito,
// porque o reembolso é feito lá. As regras abaixo valem para o que o CLIENTE vê.
const ADMIN_ONLY = /[\\/](painel|admin)[\\/]|admin-orders\.ts$|admin-order-service\.ts$/;
const files = ['app', 'components', 'lib', 'context', 'data'].flatMap(walk).filter((f) => /\.tsx?$/.test(f) && !ADMIN_ONLY.test(f));
const source = files.map((f) => readFileSync(f, 'utf8')).join('\n');
const visibleText = source.replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');

describe('consistência de informações (Etapa 2)', () => {
  it('não reativa links ou contatos antigos sem confirmação', () => {
    expect(visibleText).not.toMatch(/troque\.app|99758|SEUNUMERO|instagram\.com|facebook\.com/);
  });
  it('redes sociais ficam ocultas até a confirmação', () => {
    expect(STORE.social.instagram).toBeNull();
    expect(STORE.social.facebook).toBeNull();
  });
  it('não menciona meios de pagamento fora das regras oficiais', () => {
    expect(visibleText).not.toMatch(/Visa|Mastercard|Mercado Pago|débito|ou débito|sem juros|12x|6x/);
    expect(visibleText.match(/boleto/gi) ?? []).toHaveLength(1); // somente "Não aceitamos boleto"
    expect(COMMERCE.paymentMethods).toEqual(['pix', 'card']);
  });
  it('não promete personalização nem prazo de produção inventado', () => {
    expect(visibleText).not.toMatch(/personaliza(ção|r) (de|do|dos|seu|o) produto|personalize seu|iniciais|upload de arte/i);
    expect(visibleText).not.toMatch(/\d+ dias úteis/);
  });
  it('não promete e-mail, cadastro ou login que não existem', () => {
    expect(visibleText).not.toMatch(/Enviamos um link|realizado com sucesso|Pagamento 100% seguro/);
  });
  it('mantém o mesmo horário de atendimento nas duas formas de escrita', () => {
    const digits = (lines: readonly string[]) => lines.join(' ').match(/\d+h\d*/g)?.map((h) => h.replace(/h0+$/, 'h').replace(/h$/, '')).join(',');
    expect(digits(STORE.hours.short)).toBe(digits(STORE.hours.long));
  });
  it('dados da loja vêm da configuração central', () => {
    expect(visibleText).not.toMatch(/15\.716\.703|Barbosa Franco|3527-7550|estacaodamoda/);
  });
});
