// Contrato dos canais de aviso (ADR-012). A fila depende só destas interfaces; trocar de
// provedor é escrever outro adaptador.

export type SendResult =
  | { ok: true; messageId: string | null }
  /** `code` é curto e sem dados pessoais. `retryable`: vale tentar de novo mais tarde. */
  | { ok: false; code: string; retryable: boolean };

export interface EmailMessage {
  to: string;
  subject: string;
  html: string;
  text: string;
  /** Repetir a mesma chave não envia o e-mail duas vezes. */
  idempotencyKey: string;
  replyTo?: string;
}

export interface EmailSender {
  readonly configured: boolean;
  send(message: EmailMessage): Promise<SendResult>;
}

export interface WhatsAppTemplateMessage {
  /** DDD + número, só dígitos (10 ou 11). */
  phone: string;
  /** Nome do modelo aprovado na Meta. */
  template: string;
  /** Valores de {{1}}, {{2}}... na ordem. */
  params: string[];
}

export interface WhatsAppSender {
  readonly configured: boolean;
  sendTemplate(message: WhatsAppTemplateMessage): Promise<SendResult>;
}

export const NOT_CONFIGURED: SendResult = { ok: false, code: 'NOT_CONFIGURED', retryable: false };
