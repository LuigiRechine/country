// Dados oficiais de identificação e atendimento da Estação Country.
// Altere aqui: nenhum componente deve repetir estes valores.

export const STORE = {
  name: 'Estação Country',
  whatsapp: {
    number: '5515981335846',
    display: '(15) 98133-5846',
    defaultMessage: 'Olá! Vim pelo site e gostaria de saber mais sobre os produtos.',
  },
  phone: { display: '(15) 3527-7550', href: 'tel:+551535277550' },
  email: 'estacaodamoda.itape@gmail.com',
  // PENDENTE DE CONFIRMAÇÃO: rodapé e página de contato usavam perfis diferentes.
  social: {
    footer: {
      instagram: 'https://instagram.com/estacao.country',
      facebook: 'https://www.facebook.com/100064565327834',
    },
    contactPage: {
      instagram: 'https://instagram.com/estacaocountry',
      facebook: 'https://facebook.com/estacaocountry',
    },
  },
} as const;
