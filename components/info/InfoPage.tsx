import Navbar from '@/components/layout/Navbar';
import Footer from '@/components/layout/Footer';
import WhatsAppButton from '@/components/layout/WhatsAppButton';
import { whatsappUrl } from '@/lib/whatsapp';
import '@/styles/infoPage.css';

export default function InfoPage({ title, updatedAt, children }: { title: string; updatedAt?: string; children: React.ReactNode }) {
  return (
    <>
      <Navbar />
      <main className="info-page">
        <div className="info-page-card">
          <h1>{title}</h1>
          {children}
          <a className="info-page-cta" href={whatsappUrl()} target="_blank" rel="noopener noreferrer">
            Falar pelo WhatsApp
          </a>
          {updatedAt && <p className="info-page-updated">Última atualização: {updatedAt}</p>}
        </div>
      </main>
      <Footer />
      <WhatsAppButton />
    </>
  );
}
