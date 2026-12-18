'use client';

import { useState } from 'react';
import ProfileTab from '@/components/account/ProfileTab';
import OrdersTab, { type OrderSummaryDto } from '@/components/account/OrdersTab';
import FavoritesTab from '@/components/account/FavoritesTab';
import AddressesTab from '@/components/account/AddressesTab';
import type { AddressDto } from '@/components/account/AddressForm';
import { ACCOUNT_TABS, type AccountTab } from '@/components/account/tabs';

interface Props {
  initialTab: AccountTab;
  user: { name: string; email: string; phone: string | null; whatsappOptIn: boolean };
  whatsappNotices: boolean;
  addresses: AddressDto[];
  orders: OrderSummaryDto[];
}

export default function AccountView({ initialTab, user, whatsappNotices, addresses, orders }: Props) {
  const [activeTab, setActiveTab] = useState<AccountTab>(initialTab);

  return (
    <div className="account-layout">
      <div className="account-tabs" role="tablist">
        {ACCOUNT_TABS.map((tab) => (
          <button key={tab.id} role="tab" aria-selected={activeTab === tab.id} className={`tab-btn ${activeTab === tab.id ? 'active' : ''}`} onClick={() => setActiveTab(tab.id)}>
            {tab.label}
          </button>
        ))}
      </div>

      <div className="account-content" role="tabpanel">
        {activeTab === 'perfil' && <ProfileTab user={user} whatsappNotices={whatsappNotices} />}
        {activeTab === 'pedidos' && <OrdersTab orders={orders} />}
        {activeTab === 'favoritos' && <FavoritesTab />}
        {activeTab === 'enderecos' && <AddressesTab addresses={addresses} userName={user.name} />}
      </div>
    </div>
  );
}
