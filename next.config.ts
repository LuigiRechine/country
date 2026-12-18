import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV === "development";

// Endereços do formulário seguro de cartão (Mercado Pago). Não há lista oficial publicada; estes
// domínios foram conferidos carregando o formulário de verdade. Sem eles, o cartão não funciona.
const PAYMENT = "https://*.mercadopago.com https://*.mercadopago.com.br https://*.mlstatic.com https://*.mercadolibre.com https://*.mercadolivre.com";

// Sem nonce: ele obrigaria todas as páginas a serem geradas a cada visita. Por isso
// 'unsafe-inline' em script/style (recomendação da documentação do Next para este caso).
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' ${PAYMENT}${isDev ? " 'unsafe-eval'" : ""}`,
  `style-src 'self' 'unsafe-inline' ${PAYMENT}`,
  `img-src 'self' data: blob: ${PAYMENT}`,
  `font-src 'self' data: ${PAYMENT}`,
  `connect-src 'self' ${PAYMENT}${isDev ? " ws: wss:" : ""}`,
  `frame-src 'self' ${PAYMENT}`,
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  ...(isDev ? [] : ["upgrade-insecure-requests"]),
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  // Só este domínio (sem includeSubDomains): os subdomínios da loja ainda não são conhecidos.
  ...(isDev ? [] : [{ key: "Strict-Transport-Security", value: "max-age=31536000" }]),
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
  images: {
    // 85 é usado pelos logos das marcas; o padrão do Next 16 é apenas 75.
    qualities: [75, 85],
  },
};

export default nextConfig;
