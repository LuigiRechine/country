// Visual de confirmação preservado da antiga página de sucesso. Só deve ser
// exibido quando houver um pagamento realmente confirmado pelo servidor (Etapa 6).
import { CheckCircle, Package, ArrowRight } from 'lucide-react';
import Link from 'next/link';
import '@/styles/success.css';

interface OrderConfirmationProps {
  orderNumber: string;
  date: string;
  paymentLabel: string;
}

export default function OrderConfirmation({ orderNumber, date, paymentLabel }: OrderConfirmationProps) {
  return (
    <div className="success-page">
      <div className="success-container">
        <div className="success-icon">
          <CheckCircle size={110} strokeWidth={2} />
        </div>

        <h1>Pedido Realizado com Sucesso!</h1>
        <p className="success-subtitle">
          Obrigado por comprar na Estação Country. Seu pedido foi confirmado.
        </p>

        <div className="order-info">
          <p><strong>Número do Pedido:</strong> <span>{orderNumber}</span></p>
          <p><strong>Data:</strong> {date}</p>
        </div>

        <div className="success-details">
          <div className="detail-card">
            <Package size={28} />
            <div>
              <strong>Pagamento</strong>
              <p>{paymentLabel}</p>
            </div>
          </div>
        </div>

        <div className="success-actions">
          <Link href="/" className="btn-primary">
            Voltar para a Loja <ArrowRight size={20} />
          </Link>
          <Link href="/minha-conta" className="btn-secondary">
            Acompanhar Pedido
          </Link>
        </div>
      </div>
    </div>
  );
}
