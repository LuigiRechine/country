import type { Metadata } from "next";
import { CartProvider } from '@/context/CartContext';
import "./globals.css";
import { STORE } from "@/config/store";
import { siteUrl } from "@/lib/site";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl()),
  title: { default: STORE.name, template: `%s | ${STORE.name}` },
  description: "Botas, chapéus, roupas e acessórios country da Estação Country.",
  openGraph: { type: "website", locale: "pt_BR", siteName: STORE.name, images: [{ url: "/hero.jpg", width: 1280, height: 720, alt: STORE.name }] },
  twitter: { card: "summary_large_image" },
  formatDetection: { telephone: false },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="pt-BR"
      className="h-full antialiased"
    >
      <body className="min-h-full flex flex-col">
        <CartProvider>
          {children}
        </CartProvider>
      </body>
    </html>
  );
}
