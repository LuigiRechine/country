// Para substituir um placeholder, basta adicionar a foto em public/ e informar o
// caminho em `imagens` no cadastro do produto. Nenhum componente precisa mudar.
export const PLACEHOLDER_IMAGE = '/placeholders/produto.svg';

export const productImages = (imagens: string[]) => (imagens.length > 0 ? imagens : [PLACEHOLDER_IMAGE]);
export const mainImage = (imagens: string[]) => productImages(imagens)[0];
