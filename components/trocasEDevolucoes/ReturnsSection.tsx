'use client';

import { STORE } from '@/config/store';
import { whatsappUrl } from '@/lib/whatsapp';
import { RefreshCw, CornerDownLeft, AlertTriangle, FileText, MessageCircle } from 'lucide-react';
import '@/styles/returnsSection.css';

// Apenas o que é garantido por lei (Código de Defesa do Consumidor, art. 49) ou está
// confirmado pela loja. O texto antigo de trocas aguarda aprovação dos proprietários:
// docs/pendencias/politica-de-trocas-original.md

function WhatsAppCta({ children }: { children: React.ReactNode }) {
  return (
    <div className="returns-cta-wrap">
      <p>{children}</p>
      <div className="returns-cta-group">
        <a
          href={whatsappUrl()}
          target="_blank"
          rel="noopener noreferrer"
          className="returns-cta-btn returns-cta-btn--primary"
        >
          WhatsApp {STORE.whatsapp.display}
        </a>
      </div>
    </div>
  );
}

export default function ReturnsSection() {
  return (
    <section className="returns-section">
      <div className="returns-container">

        <header className="returns-header">
          <h1 className="returns-title">Trocas e Devoluções</h1>
          <div className="returns-divider" />
          <p className="returns-intro">
            Na Estação Country, buscamos garantir a satisfação dos nossos clientes em todas as compras. Os direitos previstos no Código de Defesa do Consumidor se aplicam a todos os pedidos.
          </p>
        </header>

        <div className="returns-content">

          {/* ── Trocas ── */}
          <div className="returns-card">
            <div className="returns-card-eyebrow">
              <RefreshCw size={14} strokeWidth={2} aria-hidden="true" />
              <span>Política de Trocas</span>
            </div>
            <h2 className="returns-card-title">Trocas</h2>
            <p>
              As condições de troca da loja, como prazo, estado do produto e custos de envio, ainda estão sendo definidas e serão publicadas nesta página.
            </p>
            <p>
              Antes de enviar qualquer produto, fale com a nossa equipe pelo WhatsApp.
            </p>

            <WhatsAppCta>Para solicitar uma troca, entre em contato pelo WhatsApp.</WhatsAppCta>
          </div>

          {/* ── Devolução ── */}
          <div className="returns-card">
            <div className="returns-card-eyebrow">
              <CornerDownLeft size={14} strokeWidth={2} aria-hidden="true" />
              <span>Arrependimento ou Desistência</span>
            </div>
            <h2 className="returns-card-title">Devolução por Arrependimento</h2>
            <p>
              Em compras feitas pela internet, o Código de Defesa do Consumidor (art. 49) permite desistir da compra em até 7 dias corridos a contar do recebimento do produto.
            </p>

            <ul className="returns-list">
              <li>
                <strong>Como solicitar:</strong> Avise a nossa equipe pelo WhatsApp dentro do prazo. As orientações para o envio do produto serão informadas no atendimento.
              </li>

              <li>
                <strong>Reembolso:</strong> Se a desistência ocorrer dentro do prazo, os valores pagos são devolvidos, conforme o parágrafo único do art. 49 do Código de Defesa do Consumidor.
              </li>
            </ul>

            <WhatsAppCta>Para iniciar uma devolução, entre em contato pelo WhatsApp.</WhatsAppCta>
          </div>

          {/* ── Defeito / Divergência ── */}
          <div className="returns-card">
            <div className="returns-card-eyebrow">
              <AlertTriangle size={14} strokeWidth={2} aria-hidden="true" />
              <span>Produto com Problema</span>
            </div>
            <h2 className="returns-card-title">Divergência ou Defeito no Produto</h2>
            <p>
              Caso você receba um produto com defeito, avariado durante o transporte ou diferente daquele adquirido, entre em contato conosco o quanto antes pelo WhatsApp. Seus direitos nesses casos são os previstos no Código de Defesa do Consumidor.
            </p>

            <div className="returns-notice">
              <strong>Importante:</strong> Confira sempre os produtos recebidos no momento da entrega. Pequenas variações de cor ou tonalidade podem ocorrer devido às configurações de tela dos dispositivos usados para visualizar as imagens.
            </div>
          </div>

          {/* ── Rodapé informativo ── */}
          <div className="returns-footer-card">
            <div className="returns-footer-row">
              <div className="returns-footer-item">
                <FileText size={22} strokeWidth={1.6} className="returns-footer-icon" aria-hidden="true" />
                <div>
                  <strong>Código de Defesa do Consumidor</strong>
                  <p>
                    Para conhecer melhor seus direitos e deveres nas relações de consumo,{' '}
                    <a href={STORE.links.cdc} target="_blank" rel="noopener noreferrer" className="returns-footer-link">
                      consulte o Código de Defesa do Consumidor
                    </a>.
                  </p>
                </div>
              </div>
              <div className="returns-footer-item">
                <MessageCircle size={22} strokeWidth={1.6} className="returns-footer-icon" aria-hidden="true" />
                <div>
                  <strong>Atendimento</strong>
                  <p>
                    Em caso de dúvidas, nossa equipe atende pelo WhatsApp: {STORE.hours.long.join('; ')}.
                  </p>
                </div>
              </div>
            </div>
          </div>

        </div>
      </div>
    </section>
  );
}
