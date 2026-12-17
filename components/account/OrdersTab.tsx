import Link from 'next/link';

export interface OrderSummaryDto {
  code: string;
  date: string;
  statusLabel: string;
  paymentLabel: string;
  totalLabel: string;
  itemCount: number;
}

export default function OrdersTab({ orders }: { orders: OrderSummaryDto[] }) {
  return (
    <div className="account-tab-content">
      <h2>Meus Pedidos</h2>
      {orders.length === 0 && <p>Você ainda não fez nenhum pedido.</p>}
      {orders.map((order) => (
        <Link key={order.code} href={`/pedidos/${order.code}`} className="order-card order-card--link">
          <div>
            <strong>Pedido {order.code}</strong>
            <p>{order.date} • {order.statusLabel}</p>
            <p>Pagamento: {order.paymentLabel} • {order.itemCount} {order.itemCount === 1 ? 'item' : 'itens'}</p>
          </div>
          <div className="order-total">{order.totalLabel}</div>
        </Link>
      ))}
    </div>
  );
}
