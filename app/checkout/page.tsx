import type { Metadata } from 'next';
import CheckoutClient from '@/components/checkout/CheckoutClient';
import { requireUser } from '@/lib/auth/dal';
import { listAddresses } from '@/lib/services/account-service';
import { onlinePaymentEnabled } from '@/lib/payments';
import { whatsappNoticesEnabled } from '@/lib/notifications';
import { formatPhone } from '@/lib/format';

export const metadata: Metadata = { title: 'Finalizar Compra' };

export default async function CheckoutPage() {
  const user = await requireUser('/checkout');
  const addresses = await listAddresses(user.id);
  return (
    <CheckoutClient
      userName={user.name}
      onlinePayment={onlinePaymentEnabled()}
      whatsappInvite={whatsappNoticesEnabled() && !user.whatsappOptIn ? formatPhone(user.phone) : null}
      addresses={addresses.map((a) => ({
        id: a.id, label: a.label, recipient: a.recipient, cep: a.cep, street: a.street, number: a.number,
        complement: a.complement, district: a.district, city: a.city, state: a.state, isDefault: a.isDefault,
      }))}
    />
  );
}
