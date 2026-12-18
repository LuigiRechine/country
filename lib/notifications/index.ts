import { env } from '@/lib/env';
import { NOT_CONFIGURED, type EmailSender, type WhatsAppSender } from '@/lib/notifications/channels';
import { ResendEmailSender } from '@/lib/notifications/resend';
import { WhatsAppCloudSender } from '@/lib/notifications/whatsapp-cloud';

const noEmail: EmailSender = { configured: false, send: async () => NOT_CONFIGURED };
const noWhatsApp: WhatsAppSender = { configured: false, sendTemplate: async () => NOT_CONFIGURED };

let override: { email?: EmailSender; whatsapp?: WhatsAppSender } = {};

/** Canais ativos (somente no servidor). Sem credenciais, ficam desligados e nada é enviado. */
export function getEmailSender(): EmailSender {
  if (override.email) return override.email;
  const e = env();
  return e.RESEND_API_KEY && e.EMAIL_FROM ? new ResendEmailSender({ apiKey: e.RESEND_API_KEY, from: e.EMAIL_FROM }) : noEmail;
}

export function getWhatsAppSender(): WhatsAppSender {
  if (override.whatsapp) return override.whatsapp;
  const e = env();
  return e.WHATSAPP_ACCESS_TOKEN && e.WHATSAPP_PHONE_NUMBER_ID
    ? new WhatsAppCloudSender({ accessToken: e.WHATSAPP_ACCESS_TOKEN, phoneNumberId: e.WHATSAPP_PHONE_NUMBER_ID, apiVersion: e.WHATSAPP_API_VERSION })
    : noWhatsApp;
}

export const emailEnabled = () => getEmailSender().configured;
/** A tela só pede a autorização do cliente quando o canal existe de verdade. */
export const whatsappNoticesEnabled = () => getWhatsAppSender().configured;

/** Apenas para testes ({} restaura). */
export function setSendersForTests(senders: { email?: EmailSender; whatsapp?: WhatsAppSender }) { override = senders; }
