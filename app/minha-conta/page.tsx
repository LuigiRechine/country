import type { Metadata } from 'next';
import Navbar from '@/components/layout/Navbar';
import Footer from '@/components/layout/Footer';
import WhatsAppButton from '@/components/layout/WhatsAppButton';
import AccountView from '@/components/account/AccountView';
import { isAccountTab } from '@/components/account/tabs';
import { requireUser } from '@/lib/auth/dal';
import { listAddresses } from '@/lib/services/account-service';
import { listOrdersForUser } from '@/lib/services/order-service';
import { whatsappNoticesEnabled } from '@/lib/notifications';
import { formatBRL } from '@/lib/money';
import { formatDateTime } from '@/lib/format';
import { ORDER_STATUS_LABEL, PAYMENT_STATUS_LABEL } from '@/lib/order-status';
import '@/styles/account.css';

export const metadata: Metadata = { title: 'Minha Conta' };

export default async function MinhaContaPage({ searchParams }: { searchParams: Promise<{ aba?: string }> }) {
  const user = await requireUser('/minha-conta');
  const { aba } = await searchParams;
  const [addresses, orders] = await Promise.all([listAddresses(user.id), listOrdersForUser(user.id)]);

  return (
    <>
      <Navbar />
      <div className="account-page">
        <div className="account-container">
          <h1>Minha Conta</h1>
          <AccountView
            initialTab={isAccountTab(aba) ? aba : 'perfil'}
            user={{ name: user.name, email: user.email, phone: user.phone, whatsappOptIn: user.whatsappOptIn }}
            whatsappNotices={whatsappNoticesEnabled()}
            addresses={addresses.map((a) => ({
              id: a.id, label: a.label, recipient: a.recipient, cep: a.cep, street: a.street, number: a.number,
              complement: a.complement, district: a.district, city: a.city, state: a.state, isDefault: a.isDefault,
            }))}
            orders={orders.map((o) => ({
              code: o.code,
              date: formatDateTime(o.createdAt),
              statusLabel: ORDER_STATUS_LABEL[o.status],
              paymentLabel: PAYMENT_STATUS_LABEL[o.paymentStatus],
              totalLabel: formatBRL(o.totalCents),
              itemCount: o.items.reduce((t, i) => t + i.quantity, 0),
            }))}
          />
        </div>
      </div>
      <Footer />
      <WhatsAppButton />
    </>
  );
}
