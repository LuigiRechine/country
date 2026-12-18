import type { Metadata } from 'next';
import Navbar from '@/components/layout/Navbar';
import PrivacySection from '@/components/privacidade/PrivacySection';
import Footer from '@/components/layout/Footer';
import WhatsAppButton from '@/components/layout/WhatsAppButton';

export const metadata: Metadata = { title: 'Política de Privacidade' };

export default function Privacidade() {
    return (
        <>
            <Navbar />
            <PrivacySection />
            <Footer />
            <WhatsAppButton />
        </>
    );
}