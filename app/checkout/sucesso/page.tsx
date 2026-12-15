import { redirect } from 'next/navigation';

// Ainda não há pagamento integrado: nenhum pedido pode ser confirmado por URL.
export default function SuccessPage() {
  redirect('/carrinho');
}
