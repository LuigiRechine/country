import { STORE } from '@/config/store';

export const whatsappUrl = (message: string = STORE.whatsapp.defaultMessage) =>
  `https://wa.me/${STORE.whatsapp.number}?text=${encodeURIComponent(message)}`;
