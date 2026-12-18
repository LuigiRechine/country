'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Menu, X, User, ShoppingCart } from 'lucide-react';
import Image from "next/image";
import { useCart } from '@/context/CartContext';
import SearchForm from '@/components/layout/SearchForm';
import '@/styles/navbar.css';

export default function Navbar() {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const { totalItens } = useCart();

  const navItems = [
    { name: 'Home', href: '/' },
    { name: 'Produtos', href: '/produtos' },
    { name: 'Masculino', href: '/produtos?genero=Masculino' },
    { name: 'Feminino', href: '/produtos?genero=Feminino' },
    { name: 'Acessórios', href: '/produtos?categoria=Acessórios' },
    { name: 'Contato', href: '/contato' },
  ];

  return (
    <>
      <nav className="navbar">
        <div className="max-w-7xl mx-auto px-6">
          <div className="flex items-center justify-between h-20">

            {/* Logo */}
            <Link href="/" className="flex items-center">
              <Image
                src="/logo.png"
                alt="Estação Country"
                width={170}
                height={65}
                loading="eager"
                className="navbar-logo"
              />
            </Link>

            {/* Desktop Menu */}
            <div className="hidden lg:flex items-center gap-6 xl:gap-8">
              {navItems.map((item) => (
                <Link key={item.name} href={item.href} className="nav-link text-lg">
                  {item.name}
                </Link>
              ))}
            </div>

            {/* Right Side Icons */}
            <div className="flex items-center gap-4">

              {/* Search - Desktop */}
              <SearchForm
                className="relative hidden lg:block"
                inputClassName="search-input pl-5 pr-12 py-2.5 w-56 xl:w-72 rounded-full text-sm focus:outline-none"
                iconClassName="absolute right-4 top-1/2 -translate-y-1/2 text-(--color-gold-400) cursor-pointer"
              />

              {/* Account */}
              <Link href="/minha-conta" aria-label="Minha conta" className="account-icon text-(--color-cream-200) hover:text-(--color-gold-400) p-2">
                <User size={24} />
              </Link>

              {/* Cart — badge dinâmico */}
              <Link href="/carrinho" aria-label={`Carrinho (${totalItens} ${totalItens === 1 ? 'item' : 'itens'})`} className="cart-icon text-(--color-cream-200) hover:text-(--color-gold-400) p-2 relative">
                <ShoppingCart size={24} />
                {totalItens > 0 && (
                  <span className="absolute -top-1 -right-1 bg-red-600 text-white text-xs font-bold w-5 h-5 rounded-full flex items-center justify-center">
                    {totalItens > 99 ? '99+' : totalItens}
                  </span>
                )}
              </Link>

              {/* Hamburger */}
              <button
                onClick={() => setIsMenuOpen(!isMenuOpen)}
                className="lg:hidden text-(--color-cream-200) p-2"
                aria-label={isMenuOpen ? 'Fechar menu' : 'Abrir menu'}
                aria-expanded={isMenuOpen}
              >
                {isMenuOpen ? <X size={28} /> : <Menu size={28} />}
              </button>
            </div>
          </div>
        </div>

        {/* Mobile Menu */}
        {isMenuOpen && (
          <div className="mobile-menu lg:hidden">
            <div className="px-6 py-8 flex flex-col gap-6 text-lg">
              {navItems.map((item) => (
                <Link
                  key={item.name}
                  href={item.href}
                  className="nav-link text-xl py-2"
                  onClick={() => setIsMenuOpen(false)}
                >
                  {item.name}
                </Link>
              ))}

              {/* Search Mobile */}
              <SearchForm
                className="relative pt-4"
                inputClassName="search-input w-full pl-5 pr-12 py-3 rounded-full focus:outline-none"
                iconClassName="absolute right-4 top-[calc(50%+8px)] -translate-y-1/2 text-(--color-gold-400) cursor-pointer"
                onSearch={() => setIsMenuOpen(false)}
              />
            </div>
          </div>
        )}
      </nav>

      {/* Spacer para compensar navbar fixa */}
      <div className="h-20" />
    </>
  );
}
