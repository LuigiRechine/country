export const slugify = (text: string) =>
  text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

/** Endereço da página do produto (o mesmo slug gravado no banco). */
export const productPath = (product: { nome: string }) => `/produtos/${slugify(product.nome)}`;
