// Abas da conta. Módulo neutro (sem 'use client'): usado pelo servidor e pelo cliente.
export const ACCOUNT_TABS = [
  { id: 'perfil', label: 'Meu Perfil' },
  { id: 'pedidos', label: 'Meus Pedidos' },
  { id: 'favoritos', label: 'Favoritos' },
  { id: 'enderecos', label: 'Endereços' },
] as const;

export type AccountTab = (typeof ACCOUNT_TABS)[number]['id'];

export const isAccountTab = (value: string | undefined): value is AccountTab => ACCOUNT_TABS.some((t) => t.id === value);
