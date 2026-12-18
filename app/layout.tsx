import type { Metadata } from "next";
import { CartProvider } from '@/context/CartContext';
import "./globals.css";
import { STORE } from "@/config/store";

export const metadata: Metadata = {
  title: { default: STORE.name, template: `%s | ${STORE.name}` },
  description: "Botas, chapéus, roupas e acessórios country da Estação Country.",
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
