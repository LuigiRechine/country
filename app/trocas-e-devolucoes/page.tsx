import type { Metadata } from 'next';
import Navbar from '@/components/layout/Navbar';
import ReturnsSection from '@/components/trocasEDevolucoes/ReturnsSection';
import Footer from '@/components/layout/Footer';
import WhatsAppButton from '@/components/layout/WhatsAppButton';

export const metadata: Metadata = {
  title: 'Trocas e Devoluções',
  description: 'Como trocar tamanho, cor ou modelo, desistir da compra ou resolver um produto com defeito.',
};

export default function TrocasEDevolucoes() {
    return (
        <>
            <Navbar />
            <ReturnsSection/>
            <Footer />
            <WhatsAppButton />
        </>
    );
}
