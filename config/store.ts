// Dados oficiais de identificação e atendimento da Estação Country.
// Altere aqui: nenhum componente deve repetir estes valores.

export const STORE = {
  name: 'Estação Country',
  legal: {
    name: 'A R L Estacao da Moda LTDA',
    cnpj: '15.716.703/0001-98',
  },
  address: {
    street: 'Rua Barbosa Franco',
    number: '97',
    district: 'Centro',
    city: 'Itapetininga',
    state: 'SP',
    cep: '18200-170',
  },
  whatsapp: {
    number: '5515981335846',
    display: '(15) 98133-5846',
    defaultMessage: 'Olá! Vim pelo site e gostaria de saber mais sobre os produtos.',
  },
  phone: { display: '(15) 3527-7550', href: 'tel:+551535277550' },
  email: 'estacaodamoda.itape@gmail.com',
  // Horário de atendimento (mesmo horário, duas formas de escrita).
  hours: {
    short: ['Seg–Sex: 9h às 18h', 'Sáb: 9h às 16h30'],
    long: ['Segunda à sexta-feira, das 9h00 às 18h00', 'Sábado, das 9h00 às 16h30'],
  },
  // PENDENTE DE CONFIRMAÇÃO DOS PROPRIETÁRIOS. Enquanto forem `null`, nenhum
  // ícone de rede social é exibido (rodapé e contato usam esta única fonte).
  social: {
    instagram: null as string | null,
    facebook: null as string | null,
  },
  links: {
    // Código de Defesa do Consumidor (Lei nº 8.078/1990), texto compilado oficial.
    cdc: 'https://www.planalto.gov.br/ccivil_03/leis/l8078compilado.htm',
    // Consulta de CEP dos Correios.
    cepSearch: 'https://buscacepinter.correios.com.br/app/endereco/index.php',
  },
} as const;

export const addressLines = () => [
  `${STORE.address.street}, Nº ${STORE.address.number}`,
  `${STORE.address.district}, ${STORE.address.city} – ${STORE.address.state}, ${STORE.address.cep}`,
];
