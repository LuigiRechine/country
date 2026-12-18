'use client';

import Link from 'next/link';
import { STORE } from '@/config/store';
import '@/styles/privacySection.css';

export default function PrivacySection() {
  return (
    <section className="privacy-section">
      <div className="privacy-container">

        <header className="privacy-header">
          <h1 className="privacy-title">Política de Privacidade</h1>
          <div className="privacy-divider" />
        </header>

        <div className="privacy-content">

          <p>{STORE.legal.name}, nome fantasia {STORE.name}, inscrita no CNPJ nº {STORE.legal.cnpj}, com sede na {STORE.address.street}, nº {STORE.address.number}, {STORE.address.district}, {STORE.address.city}/{STORE.address.state}, CEP {STORE.address.cep}, zela e respeita a privacidade de seus clientes e trata os dados pessoais, coletados por meio do site estacaocountry.com.br, bem como de seus demais canais digitais, em conformidade com a Lei nº 13.709/2018 (LGPD).</p>

          <p>Esta Política de Privacidade destina-se a informá-lo sobre o modo como nós utilizamos e divulgamos informações coletadas em suas visitas à nossa Loja Virtual e em mensagens que trocamos com você. Esta Política de Privacidade aplica-se somente a informações coletadas por meio da Loja Virtual.</p>

          <p className="privacy-highlight">AO ACESSAR A LOJA VIRTUAL, ENVIAR COMUNICAÇÕES OU FORNECER QUALQUER TIPO DE DADO PESSOAL, VOCÊ DECLARA ESTAR CIENTE COM RELAÇÃO AOS TERMOS AQUI PREVISTOS E DE ACORDO COM A POLÍTICA DE PRIVACIDADE, A QUAL DESCREVE AS FINALIDADES E FORMAS DE TRATAMENTO DE SEUS DADOS PESSOAIS QUE VOCÊ DISPONIBILIZAR NA LOJA VIRTUAL.</p>

          <p>Esta Política de Privacidade fornece uma visão geral de nossas práticas de privacidade e das escolhas que você pode fazer, bem como direitos que você pode exercer em relação aos Dados Pessoais tratados por nós. Se você tiver alguma dúvida sobre o uso de Dados Pessoais, entre em contato conosco pelo telefone <a href={STORE.phone.href} className="privacy-link">{STORE.phone.display}</a> ou pelo e-mail <a href={`mailto:${STORE.email}`} className="privacy-link">{STORE.email}</a>.</p>

          <p>Além disso, a Política de Privacidade não se aplica a quaisquer aplicativos, produtos, serviços, site ou recursos de mídia social de terceiros que possam ser oferecidos ou acessados por meio da Loja Virtual. O acesso a esses links fará com que você deixe a Loja Virtual e possa resultar na coleta ou compartilhamento de informações sobre você por terceiros. Nós não controlamos, endossamos ou fazemos quaisquer representações sobre esses sites de terceiros ou suas práticas de privacidade, que podem ser diferentes das nossas. Recomendamos que você revise a política de privacidade de qualquer site com o qual você interaja antes de permitir a coleta e o uso de seus Dados Pessoais.</p>

          <p>Caso você nos envie Dados Pessoais referentes a outras pessoas físicas, você declara ter a competência para fazê-lo e declara ter obtido o consentimento necessário para autorizar o uso de tais informações nos termos desta Política de Privacidade.</p>

          {/* 1 */}
          <h2 className="privacy-section-title">1. Definições</h2>
          <p>Para os fins desta Política de Privacidade:</p>
          <ul className="privacy-list">
            <li><strong>“Dados Pessoais”</strong> significa qualquer informação que, direta ou indiretamente, identifique ou possa identificar uma pessoa natural, como por exemplo, nome, CPF, data de nascimento, endereço IP, dentre outros;</li>
            <li><strong>“Dados Pessoais Sensíveis”</strong> significa qualquer informação que revele, em relação a uma pessoa natural, origem racial ou étnica, convicção religiosa, opinião política, filiação a sindicato ou a organização de caráter religioso, filosófico ou político, dado referente à saúde ou à vida sexual, dado genético ou biométrico;</li>
            <li><strong>“Tratamento de Dados Pessoais”</strong> significa qualquer operação efetuada no âmbito dos Dados Pessoais, por meio de meios automáticos ou não, tal como a recolha, gravação, organização, estruturação, armazenamento, adaptação ou alteração, recuperação, consulta, utilização, divulgação por transmissão, disseminação ou, alternativamente, disponibilização, harmonização ou associação, restrição, eliminação ou destruição. Também é considerado Tratamento de Dados Pessoais qualquer outra operação prevista nos termos da legislação aplicável;</li>
            <li><strong>“Leis de Proteção de Dados”</strong> significa todas as disposições legais que regulem o Tratamento de Dados Pessoais, incluindo, porém sem se limitar, a Lei nº 13.709/18, Lei Geral de Proteção de Dados Pessoais.</li>
          </ul>

          {/* 2 */}
          <h2 className="privacy-section-title">2. Uso de Dados Pessoais</h2>
          <p>Coletamos e usamos Dados Pessoais para gerenciar seu relacionamento conosco e melhor atendê-lo quando você estiver adquirindo produtos e/ou serviços na Loja Virtual, personalizando e melhorando sua experiência. Exemplos de como usamos os dados incluem:</p>
          <ul className="privacy-list">
            <li>Viabilizar que você adquira produtos e/ou serviços na Loja Virtual;</li>
            <li>Para confirmar ou corrigir as informações que temos sobre você;</li>
            <li>Para personalizar sua experiência de uso da Loja Virtual;</li>
            <li>
              Para entrarmos em contato por telefone, WhatsApp ou endereço de
              e-mail fornecido, enviando informações sobre pedidos, atendimento,
              suporte ou demais comunicações relacionadas aos serviços da Loja Virtual.
            </li>
          </ul>
          <p>Além disso, os Dados Pessoais fornecidos também podem ser utilizados na forma que julgarmos necessária ou adequada: (a) nos termos das Leis de Proteção de Dados; (b) para atender exigências de processo judicial; (c) para cumprir decisão judicial, decisão regulatória ou decisão de autoridades competentes, incluindo autoridades fora do país de residência; (d) para proteger nossas operações; (e) para proteger direitos, privacidade, segurança nossos, seus ou de terceiros; (f) para detectar e prevenir fraude; (g) permitir-nos usar as ações disponíveis ou limitar danos que venhamos a sofrer; (h) de outros modos permitidos por lei.</p>
          <p className="privacy-highlight">A PLATAFORMA NÃO SE DESTINA A PESSOAS COM MENOS DE 18 (DEZOITO) ANOS E PEDIMOS QUE TAIS PESSOAS NÃO NOS FORNEÇAM QUALQUER DADO PESSOAL.</p>

          {/* 3 */}
          <h2 className="privacy-section-title">3. Não Fornecimento de Dados Pessoais</h2>
          <p>Você não é obrigado a compartilhar os Dados Pessoais que solicitamos, no entanto, se você optar por não os compartilhar, em alguns casos, não poderemos fornecer a você acesso completo à Loja Virtual, alguns recursos especializados ou ser capaz de prestar a assistência necessária ou, ainda, viabilizar a entrega do produto ou prestar o serviço contratado por você.</p>

          {/* 4 */}
          <h2 className="privacy-section-title">4. Dados Coletados</h2>
          <p>O público em geral poderá navegar na Loja Virtual sem necessidade de qualquer cadastro e envio de Dados Pessoais. No entanto, algumas das funcionalidades da Loja Virtual poderão depender de cadastro e envio de Dados Pessoais como concluir a compra/contratação do serviço e/ou a viabilizar a entrega do produto/prestação do serviço por nós.</p>
          <p>No contato com a Loja Virtual, nós poderemos coletar:</p>
          <ul className="privacy-list">
            <li><strong>Dados de contato.</strong> Nome, sobrenome, número de telefone, cidade, Estado e endereço de e-mail; e</li>
          </ul>
          <p>Durante o cadastro e utilização da conta na Loja Virtual, também poderemos coletar:</p>

          <ul className="privacy-list">
            <li><strong>Dados cadastrais.</strong> Nome completo, CPF, data de nascimento, endereço de entrega, telefone, endereço de e-mail e demais informações necessárias para identificação do usuário.</li>

            <li><strong>Dados de autenticação.</strong> Informações utilizadas para acesso à conta, como endereço de e-mail e senha.</li>

            <li><strong>Histórico da conta.</strong> Informações relacionadas às compras realizadas, pedidos efetuados, produtos favoritos, carrinho de compras, devoluções, trocas e demais interações realizadas na plataforma.</li>

            <li><strong>Informações que você envia.</strong> Informações que você envia via formulário (dúvidas, reclamações, sugestões, críticas, elogios etc.).</li>
          </ul>


          <p>Na navegação geral na Loja Virtual, nós poderemos coletar:</p>
          <ul className="privacy-list">
            <li><strong>Dados de localização.</strong> Dados de geolocalização quando você acessa a Loja Virtual;</li>
            <li><strong>Preferências.</strong> Informações sobre suas preferências e interesses em relação aos produtos/serviços;</li>
            <li><strong>Dados de navegação na Loja Virtual.</strong> Informações sobre suas visitas e atividades na Loja Virtual, incluindo o conteúdo com o qual você visualiza e interage, informações sobre o navegador e o dispositivo que você está usando, seu endereço IP, sua localização, o endereço do site a partir do qual você chegou;</li>
            <li><strong>Dados anônimos ou agregados.</strong> Respostas anônimas para pesquisas ou informações anônimas e agregadas sobre como a Loja Virtual é usufruída; e</li>
            <li><strong>Outras informações que podemos coletar.</strong> Outras informações que não revelem especificamente a sua identidade, tais como informações sobre navegador e dispositivo, dados de uso da Loja Virtual e informações coletadas por meio de cookies, pixel tags e outras tecnologias.</li>
          </ul>
          <p>Nós não coletamos Dados Pessoais Sensíveis.</p>

          {/* 5 */}
          <h2 className="privacy-section-title">5. Compartilhamento de Dados Pessoais com Terceiros</h2>
          <p>Nós poderemos compartilhar seus Dados Pessoais:</p>
          <ul className="privacy-list">
            <li>Com a(s) empresa(s) parceira(s) que você selecionar ou optar em enviar os seus dados, dúvidas, perguntas etc., bem como com provedores de serviços ou parceiros para gerenciar ou suportar certos aspectos de nossas operações comerciais em nosso nome;</li>
            <li>Com os serviços que enviam os avisos dos seus pedidos: o seu e-mail ao serviço de envio de e-mails e, somente se você autorizar, o seu telefone ao WhatsApp. Você pode retirar essa autorização a qualquer momento em Minha Conta;</li>
            <li>Com terceiros, com o objetivo de nos ajudar a gerenciar a Loja Virtual; e</li>
            <li>Com terceiros, caso ocorra qualquer reorganização, fusão, venda, joint venture, cessão, transmissão ou transferência de toda ou parte da nossa empresa, ativo ou capital.</li>
          </ul>

          <h2 className="privacy-section-title">
            6. Processamento de Pagamentos
          </h2>

          <p>
            Para concluir compras realizadas na Loja Virtual, poderão ser utilizados
            serviços de processamento de pagamentos fornecidos por empresas
            especializadas e devidamente autorizadas.
          </p>

          <p>
            Os meios de pagamento aceitos pela loja estão descritos na página{' '}
            <Link href="/pagamentos" className="privacy-link">Pagamentos</Link>. As informações financeiras necessárias para o
            processamento dessas transações poderão ser tratadas diretamente pelos
            provedores de pagamento contratados, observadas suas respectivas
            Políticas de Privacidade e padrões de segurança.
          </p>

          <p>
            A Estação Country não armazena os dados completos de cartões utilizados
            nas compras, sendo essas informações tratadas
            diretamente pelos provedores de pagamento responsáveis pela transação.
          </p>

          <p>
            Os endereços de entrega que você cadastra e os dados dos seus pedidos ficam armazenados na sua conta para processar a compra, a entrega e o atendimento. Quando o pagamento é combinado pelo WhatsApp, a conversa acontece em um serviço de terceiros, sujeito à sua própria política de privacidade.
          </p>

          {/* 6 */}
          <h2 className="privacy-section-title">7. Transferências Internacionais de Dados</h2>
          <p>Dados Pessoais e informações de outras naturezas coletadas por nós podem ser transferidos ou acessados por entidades pertencentes ao grupo corporativo das empresas parceiras em todo o mundo de acordo com esta Política de Privacidade.</p>

          {/* 7 */}
          <h2 className="privacy-section-title">8. Forma de Coleta Automática de Dados Pessoais</h2>
          <p>Quando você visita a Loja Virtual, ela pode armazenar ou recuperar informações em seu navegador, seja na forma de cookies e de outras tecnologias semelhantes. Essas informações podem ser sobre você, suas preferências ou seu dispositivo e são usadas principalmente para que a Loja Virtual funcione como você espera.</p>
          <p>De acordo com esta Política de Privacidade, nós e nossos prestadores de serviços terceirizados podemos coletar seus Dados Pessoais de diversas formas, incluindo, entre outros:</p>
          <ul className="privacy-list">
            <li><strong>Armazenamento local do navegador:</strong> O carrinho de compras é guardado no seu próprio navegador, para que os itens escolhidos não se percam ao recarregar a página.</li>
            <li><strong>Por meio do navegador ou do dispositivo:</strong> Algumas informações são coletadas pela maior parte dos navegadores ou automaticamente por meio de dispositivos de acesso à internet, como o tipo de computador, resolução da tela, nome e versão do sistema operacional, modelo e fabricante do dispositivo, idioma, tipo e versão do navegador de Internet que está utilizando.</li>
            <li><strong>Uso de cookies:</strong> Os cookies permitem a coleta de informações tais como o tipo de navegador, o tempo dispendido na Loja Virtual, as páginas visitadas, as preferências de idioma, e outros dados de tráfego anônimos. Caso não deseje que suas informações sejam coletadas por meio de cookies, você pode configurar os cookies no menu “opções” ou “preferências” do seu browser.</li>
            <li><strong>Uso de pixel tags e outras tecnologias similares:</strong> Pixel tags (também conhecidos como Web beacons e GIFs invisíveis) podem ser utilizados para rastrear ações de usuários da Loja Virtual, medir o sucesso das nossas campanhas de marketing e coletar dados estatísticos sobre o uso da Loja Virtual e taxas de resposta.</li>
          </ul>

          {/* 8 */}
          <h2 className="privacy-section-title">9. Direitos do Usuário</h2>
          <p>Você pode, a qualquer momento, requerer: (i) confirmação de que seus Dados Pessoais estão sendo tratados; (ii) acesso aos seus Dados Pessoais; (iii) correções a dados incompletos, inexatos ou desatualizados; (iv) anonimização, bloqueio ou eliminação de dados desnecessários, excessivos ou tratados em desconformidade com o disposto em lei; (v) portabilidade de Dados Pessoais a outro prestador de serviços; (vi) eliminação de Dados Pessoais tratados com seu consentimento, na medida do permitido em lei; (vii) informações sobre as entidades às quais seus Dados Pessoais tenham sido compartilhados; (viii) informações sobre a possibilidade de não fornecer o consentimento e sobre as consequências da negativa; e (ix) revogação do consentimento.</p>
          <p>Você deverá ter em mente que, em certos casos (por exemplo, devido a requisitos legais), o seu pedido poderá não ser imediatamente satisfeito, além de que nós poderemos não conseguir atendê-lo por conta de cumprimento de obrigações legais.</p>

          {/* 9 */}
          <h2 className="privacy-section-title">10. Segurança dos Dados Pessoais</h2>
          <p>Buscamos adotar as medidas técnicas e organizacionais previstas pelas Leis de Proteção de Dados adequadas para proteção dos Dados Pessoais na nossa organização. Infelizmente, nenhuma transmissão ou sistema de armazenamento de dados tem a garantia de serem 100% seguros. Caso tenha motivos para acreditar que sua interação conosco tenha deixado de ser segura, favor nos notificar imediatamente.</p>
          <p>Recomendamos que cada usuário mantenha sua senha em sigilo e não a compartilhe com terceiros.</p>

          {/* 10 */}
          <h2 className="privacy-section-title">11. Links de Hipertexto para Outros Sites e Redes Sociais</h2>
          <p>A Loja Virtual poderá, de tempos a tempos, conter links de hipertexto que redirecionará você para sites das redes dos nossos parceiros, anunciantes, fornecedores etc. Se você clicar em um desses links para qualquer um desses sites, lembramos que cada site possui as suas próprias práticas de privacidade e que não somos responsáveis por essas políticas.</p>
          <p>Não nos responsabilizamos pelas políticas e práticas de coleta, uso e divulgação de outras organizações, tais como Facebook, Apple, Google, Microsoft, ou de qualquer outro desenvolvedor de software ou provedor de aplicativo. Nós recomendamos que você se informe sobre a política de privacidade de cada site visitado ou de cada prestador de serviço utilizado.</p>

          {/* 11 */}
          <h2 className="privacy-section-title">12. Atualizações desta Política de Privacidade</h2>
          <p>Se modificarmos nossa Política de Privacidade, publicaremos o novo texto na Loja Virtual, com a data de revisão atualizada. Podemos alterar esta Política de Privacidade a qualquer momento. Caso haja alteração significativa nos termos dessa Política de Privacidade, podemos informá-lo por meio das informações de contato que tivermos em nosso banco de dados ou por meio de notificação em nossa Loja Virtual.</p>
          <p>Recordamos que nós temos como compromisso não tratar os seus Dados Pessoais de forma incompatível com os objetivos descritos acima, exceto se de outra forma requerido por lei ou ordem judicial.</p>
          <p>Sua utilização da Loja Virtual após as alterações significa que aceitou as Políticas de Privacidade revisadas. Caso, após a leitura da versão revisada, você não esteja de acordo com seus termos, favor encerrar o acesso à Loja Virtual.</p>

          <div className="privacy-footer-note">
            <p>Última atualização: Dezembro de 2026</p>
            <p>Em caso de dúvidas, entre em contato: <a href={`mailto:${STORE.email}`} className="privacy-link">{STORE.email}</a> · <a href={STORE.phone.href} className="privacy-link">{STORE.phone.display}</a></p>
          </div>

        </div>
      </div>
    </section>
  );
}
