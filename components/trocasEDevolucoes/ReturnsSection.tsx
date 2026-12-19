import Link from 'next/link';
import { POLICIES } from '@/config/policies';
import { STORE } from '@/config/store';
import { whatsappUrl } from '@/lib/whatsapp';
import { RefreshCw, CornerDownLeft, AlertTriangle, FileText, MessageCircle, Package } from 'lucide-react';
import '@/styles/returnsSection.css';

// Os prazos vêm de config/policies.ts. Proposta em revisão pelo jurídico:
// docs/pendencias/politicas-revisao-juridica.md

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
            Não serviu, mudou de ideia ou chegou com problema? Encontre o seu caso abaixo. Estas condições complementam, e nunca reduzem, os seus direitos no Código de Defesa do Consumidor.
          </p>
        </header>

        <div className="returns-content">

          {/* ── Trocas ── */}
          <div className="returns-card">
            <div className="returns-card-eyebrow">
              <RefreshCw size={14} strokeWidth={2} aria-hidden="true" />
              <span>Tamanho, cor ou modelo</span>
            </div>
            <h2 className="returns-card-title">Trocas</h2>
            <p>
              Se o produto não serviu ou você prefere outro, pode pedir a troca em até {POLICIES.exchangeDays} dias corridos depois do recebimento.
            </p>

            <ul className="returns-list">
              <li>
                <strong>Estado do produto:</strong> sem uso, com etiquetas, embalagem original e tudo o que veio junto. Experimentar a peça não é problema. Prove as botas e os calçados em piso limpo, para não marcar a sola.
              </li>
              <li>
                <strong>Frete da primeira troca:</strong> você paga o envio até a loja, e nós pagamos o reenvio do novo produto, por PAC. Essa gratuidade não vale para produtos em promoção.
              </li>
              <li>
                <strong>Outras trocas do mesmo pedido:</strong> os fretes de ida e volta são por sua conta, exceto em caso de defeito ou erro da loja.
              </li>
              <li>
                <strong>Diferença de valor:</strong> consideramos o valor que você pagou. Se o novo produto custar mais, você paga a diferença. Se custar menos, escolhe entre crédito na loja e reembolso.
              </li>
              <li>
                <strong>Estoque:</strong> a troca depende da disponibilidade. Se não houver o que você procura, pode escolher outro produto, ficar com crédito ou receber o dinheiro de volta.
              </li>
            </ul>

            <WhatsAppCta>Fale com a gente antes de enviar o produto. Para pedir uma troca, use o WhatsApp.</WhatsAppCta>
          </div>

          {/* ── Devolução ── */}
          <div className="returns-card">
            <div className="returns-card-eyebrow">
              <CornerDownLeft size={14} strokeWidth={2} aria-hidden="true" />
              <span>Arrependimento ou Desistência</span>
            </div>
            <h2 className="returns-card-title">Devolução por Arrependimento</h2>
            <p>
              Em compras feitas pelo site, você pode desistir em até {POLICIES.regretDays} dias corridos, contados do recebimento, sem precisar explicar o motivo (art. 49 do Código de Defesa do Consumidor). Isso vale também para produtos em promoção.
            </p>

            <ul className="returns-list">
              <li>
                <strong>Como pedir:</strong> avise dentro do prazo, pelo WhatsApp ou pelo e-mail{' '}
                <a href={`mailto:${STORE.email}`} className="returns-footer-link">{STORE.email}</a>, com o número do pedido. Confirmamos que recebemos o aviso.
              </li>
              <li>
                <strong>Envio de volta:</strong> sem custo para você. Orientamos como postar o produto.
              </li>
              <li>
                <strong>Estado do produto:</strong> devolva sem uso além da prova, de preferência na embalagem original, com etiquetas e tudo o que veio junto.
              </li>
              <li>
                <strong>Reembolso:</strong> devolvemos tudo o que foi pago, inclusive o frete da compra. Os prazos estão em{' '}
                <Link href="/cancelamentos" className="returns-footer-link">Cancelamentos</Link>.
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
            <h2 className="returns-card-title">Defeito, avaria ou produto errado</h2>

            <ul className="returns-list">
              <li>
                <strong>Produto errado ou danificado no transporte:</strong> avise assim que perceber e envie fotos do produto e da embalagem. Corrigimos sem custo para você.
              </li>
              <li>
                <strong>Defeito de fabricação:</strong> o prazo para reclamar é de {POLICIES.legalWarrantyDays} dias. Veja como funciona em{' '}
                <Link href="/garantia" className="returns-footer-link">Garantia dos Produtos</Link>.
              </li>
              <li>
                <strong>Fretes:</strong> quando o problema é do produto ou da loja, todos os envios são por nossa conta.
              </li>
            </ul>

            <div className="returns-notice">
              <strong>Importante:</strong> confira os produtos assim que receber. A cor pode parecer um pouco diferente conforme a tela em que você viu as fotos.
            </div>
          </div>

          {/* ── Envio ── */}
          <div className="returns-card">
            <div className="returns-card-eyebrow">
              <Package size={14} strokeWidth={2} aria-hidden="true" />
              <span>Como enviar</span>
            </div>
            <h2 className="returns-card-title">Preparando o pacote</h2>
            <ul className="returns-list">
              <li>Espere a nossa orientação antes de postar, para o pacote ser identificado na chegada.</li>
              <li>Coloque junto a nota fiscal ou uma declaração de conteúdo com o número do pedido.</li>
              <li>Proteja a caixa original com outra embalagem. Não cole fita ou etiqueta direto nela.</li>
              <li>Guarde o comprovante de postagem.</li>
            </ul>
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
                  <p>Última atualização: {POLICIES.updatedAt}.</p>
                </div>
              </div>
            </div>
          </div>

        </div>
      </div>
    </section>
  );
}
