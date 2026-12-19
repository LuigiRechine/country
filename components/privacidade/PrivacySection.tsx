import Link from 'next/link';
import { POLICIES } from '@/config/policies';
import { STORE } from '@/config/store';
import '@/styles/privacySection.css';

// Descreve o que o site realmente faz. Ao ligar um serviço novo (análise de visitas, anúncios,
// sistema da loja, CPF no cadastro), atualize este texto antes.
// Em revisão pelo jurídico: docs/pendencias/politicas-revisao-juridica.md

export default function PrivacySection() {
  return (
    <section className="privacy-section">
      <div className="privacy-container">

        <header className="privacy-header">
          <h1 className="privacy-title">Política de Privacidade</h1>
          <div className="privacy-divider" />
        </header>

        <div className="privacy-content">

          <p>Esta página explica quais dados pessoais a {STORE.name} usa, para quê, com quem compartilha e como você pode exercer os seus direitos, conforme a Lei Geral de Proteção de Dados (Lei nº 13.709/2018, a LGPD).</p>

          <h2 className="privacy-section-title">1. Quem é responsável pelos seus dados</h2>
          <p>{STORE.legal.name}, nome fantasia {STORE.name}, CNPJ {STORE.legal.cnpj}, com sede na {STORE.address.street}, nº {STORE.address.number}, {STORE.address.district}, {STORE.address.city}/{STORE.address.state}, CEP {STORE.address.cep}.</p>
          <p>Canal para assuntos de privacidade: <a href={`mailto:${STORE.email}`} className="privacy-link">{STORE.email}</a> ou <a href={STORE.phone.href} className="privacy-link">{STORE.phone.display}</a>.</p>

          <h2 className="privacy-section-title">2. Quais dados usamos</h2>
          <p>Você pode ver os produtos sem se cadastrar. Para comprar, precisamos de alguns dados:</p>
          <ul className="privacy-list">
            <li><strong>Cadastro:</strong> nome, e-mail, telefone (se informado) e senha. A senha é guardada de forma protegida, e ninguém da loja consegue lê-la.</li>
            <li><strong>Entrega:</strong> nome de quem recebe e endereço completo.</li>
            <li><strong>Pedidos:</strong> produtos, valores, forma de pagamento escolhida, situação do pagamento e da entrega.</li>
            <li><strong>Pagamento com cartão:</strong> os dados do cartão e o documento do titular são usados só para processar o pagamento. Nós não guardamos o número completo, o código de segurança nem esse documento.</li>
            <li><strong>Atendimento:</strong> o que você nos envia por WhatsApp, e-mail ou telefone, como mensagens e fotos.</li>
            <li><strong>Dados técnicos:</strong> endereço IP, tipo de navegador e registros de acesso e de erro, usados para manter o site funcionando e seguro.</li>
          </ul>
          <p>Não pedimos dados sensíveis, como os de saúde, religião ou opinião política, e não usamos a localização do seu aparelho.</p>

          <h2 className="privacy-section-title">3. Para que usamos e com que base legal</h2>
          <ul className="privacy-list">
            <li><strong>Vender, cobrar, entregar, trocar e atender:</strong> necessário para cumprir o contrato de compra.</li>
            <li><strong>Avisar por e-mail sobre o seu pedido e a sua conta:</strong> também faz parte desse contrato.</li>
            <li><strong>Avisar pelo WhatsApp sobre o seu pedido:</strong> só com o seu consentimento. Você pode retirá-lo quando quiser em Minha Conta.</li>
            <li><strong>Emitir documentos fiscais e cumprir obrigações da loja:</strong> obrigação legal.</li>
            <li><strong>Prevenir fraudes, limitar tentativas de acesso e proteger o site:</strong> interesse legítimo da loja e dos clientes.</li>
            <li><strong>Defender direitos em processos:</strong> exercício regular de direitos.</li>
          </ul>
          <p>Não vendemos os seus dados e não enviamos propaganda sem a sua autorização.</p>

          <h2 className="privacy-section-title">4. Com quem compartilhamos</h2>
          <p>Compartilhamos somente o necessário para cada serviço:</p>
          <ul className="privacy-list">
            <li><strong>Empresa de pagamentos:</strong> para processar PIX, cartão e reembolsos e prevenir fraudes. Veja também <Link href="/pagamentos" className="privacy-link">Pagamentos</Link>.</li>
            <li><strong>Correios:</strong> o CEP, para calcular o frete, e nome e endereço, para entregar.</li>
            <li><strong>Serviço de consulta de CEP:</strong> somente o CEP digitado, para preencher o endereço.</li>
            <li><strong>Hospedagem e banco de dados:</strong> onde o site funciona e as informações ficam guardadas.</li>
            <li><strong>Serviços de e-mail e WhatsApp:</strong> para enviar os avisos e conversar com você.</li>
            <li><strong>Autoridades:</strong> quando a lei ou uma ordem judicial exigir.</li>
          </ul>
          <p>As conversas pelo WhatsApp também seguem a política de privacidade desse aplicativo.</p>

          <h2 className="privacy-section-title">5. Dados fora do Brasil</h2>
          <p>Alguns desses fornecedores são empresas internacionais e podem guardar ou acessar dados em outros países. Nesses casos, a transferência deve seguir as regras da LGPD.</p>

          <h2 className="privacy-section-title">6. Cookies e armazenamento no navegador</h2>
          <ul className="privacy-list">
            <li><strong>Cookie de acesso:</strong> mantém você conectado à sua conta por até 30 dias, ou até você sair. É necessário para o site funcionar.</li>
            <li><strong>Carrinho:</strong> os produtos escolhidos ficam guardados no seu próprio navegador.</li>
            <li><strong>Pagamento com cartão:</strong> a empresa de pagamentos pode usar cookies e dados do aparelho na etapa do cartão, para segurança e prevenção de fraudes.</li>
          </ul>
          <p>Hoje não usamos cookies de publicidade nem de análise de visitas. Se isso mudar, esta página será atualizada e pediremos a sua escolha quando for necessário.</p>

          <h2 className="privacy-section-title">7. Por quanto tempo guardamos</h2>
          <ul className="privacy-list">
            <li><strong>Conta e endereços:</strong> enquanto a conta existir ou até você pedir a exclusão.</li>
            <li><strong>Pedidos e pagamentos:</strong> pelos prazos exigidos pelas leis fiscais e de defesa do consumidor, mesmo depois de encerrada a conta.</li>
            <li><strong>Registros técnicos:</strong> pelo tempo necessário para a segurança e para cumprir a lei.</li>
          </ul>
          <p>Depois disso, os dados são apagados ou deixam de identificar você.</p>

          <h2 className="privacy-section-title">8. Os seus direitos</h2>
          <p>A LGPD (art. 18) permite que você, sem custo:</p>
          <ul className="privacy-list">
            <li>confirme se usamos os seus dados e tenha acesso a eles;</li>
            <li>corrija dados incompletos, errados ou desatualizados;</li>
            <li>peça que dados desnecessários, excessivos ou usados em desacordo com a lei sejam bloqueados, apagados ou deixem de identificar você;</li>
            <li>peça a portabilidade, conforme as regras da autoridade nacional;</li>
            <li>saiba com quem compartilhamos os seus dados;</li>
            <li>saiba o que acontece se não der um consentimento, retire o que já deu e peça a exclusão dos dados usados com base nele.</li>
          </ul>
          <p>Nome, telefone, endereços e a autorização do WhatsApp podem ser alterados em Minha Conta. Para os demais pedidos, escreva para <a href={`mailto:${STORE.email}`} className="privacy-link">{STORE.email}</a>. Podemos pedir uma confirmação de identidade, para não entregar os seus dados a outra pessoa. Se um dado precisar ser mantido por lei, explicaremos o motivo.</p>
          <p>Você também pode reclamar à Autoridade Nacional de Proteção de Dados (ANPD) e aos órgãos de defesa do consumidor.</p>

          <h2 className="privacy-section-title">9. Segurança</h2>
          <p>Usamos conexão criptografada, senhas protegidas, acesso restrito e limite de tentativas de entrada. Nenhum sistema é totalmente imune a falhas. Se houver um incidente que possa causar risco ou dano relevante a você, avisaremos você e a ANPD, como a lei determina.</p>
          <p>Use uma senha só para este site e não a compartilhe. A loja nunca pede a sua senha.</p>

          <h2 className="privacy-section-title">10. Menores de 18 anos</h2>
          <p>As compras e contas do site são para maiores de 18 anos. Se soubermos que um menor se cadastrou sem a participação do responsável, apagaremos os dados.</p>

          <h2 className="privacy-section-title">11. Mudanças nesta política</h2>
          <p>Quando este texto mudar, a nova versão será publicada aqui, com a data. Se a mudança for importante para quem já tem conta, avisaremos também por e-mail ou no site.</p>

          <div className="privacy-footer-note">
            <p>Última atualização: {POLICIES.updatedAt}</p>
          </div>

        </div>
      </div>
    </section>
  );
}
