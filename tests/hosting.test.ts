import { describe, expect, it } from 'vitest';
import { ipFromHeaders } from '@/lib/auth/request';

describe('IP do visitante', () => {
  it('o valor da hospedagem vale mais que o enviado pelo visitante', () => {
    expect(ipFromHeaders(new Headers({ 'x-real-ip': '203.0.113.7', 'x-forwarded-for': '1.1.1.1, 203.0.113.7' }))).toBe('203.0.113.7');
    expect(ipFromHeaders(new Headers({ 'x-forwarded-for': '203.0.113.8, 10.0.0.1' }))).toBe('203.0.113.8');
    expect(ipFromHeaders(new Headers())).toBe('unknown');
  });
});
