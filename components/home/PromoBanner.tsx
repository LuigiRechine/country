'use client';

import '@/styles/promoBanner.css';
import { COMMERCE } from '@/config/commerce';
import { Truck, CreditCard, Award } from 'lucide-react';

const promoItems = [
  {
    icon: <Award size={36} />,
    title: "PRODUTOS ORIGINAIS",
    description: "Trabalhamos apenas com marcas reconhecidas.",
  },
  {
    icon: <Truck size={36} />,
    title: "ENTREGA PARA TODO O BRASIL",
    description: `Frete grátis no PAC a partir de R$ ${COMMERCE.freeShippingThresholdCents / 100} para Sul, Sudeste e Centro-Oeste.`,
  },
  {
    icon: <CreditCard size={36} />,
    title: "PARCELAMENTO FACILITADO",
    description: `Compre em até ${COMMERCE.maxCardInstallments}x no cartão de crédito.`,
  },
];

export default function PromoBanner() {
  return (
    <section className="promo-banner">
      <div className="promo-container">
        <div className="promo-content">
          {promoItems.map((item, index) => (
            <div key={index} className="promo-item">
              <div className="promo-icon">
                {item.icon}
              </div>
              <h3 className="promo-title">{item.title}</h3>
              <p className="promo-description">{item.description}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}